// Sums of a cart and an order (docs/08-payments.md §9). Pure; kopiyky only. The server's answer is the only truth.
import type { DeliveryType, Unit } from "../../shared/types";
import { toHex } from "../core/crypto";

export interface PriceLine {
  variantId: string;
  categoryId: string;
  /** Kopiyky, at the moment of the quote. */
  price: number;
  qty: number;
}

/** What a checked promo code gives. */
export interface Discount {
  type: "percent" | "amount";
  /** Percent or kopiyky. */
  value: number;
  /** null = the whole cart. */
  categoryId: string | null;
}

export interface Totals {
  itemsTotal: number;
  discount: number;
  /** 0 = free; null = Nova Poshta's rates, paid to the carrier on delivery. */
  deliveryCost: number | null;
  total: number;
  /** «До безкоштовної доставки ще N»; null = nothing to show. */
  toFreeDelivery: number | null;
}

export function itemsTotal(lines: readonly PriceLine[]): number {
  return lines.reduce((sum, l) => sum + l.price * l.qty, 0);
}

/** The part of the cart a promo code works on. */
export function eligibleTotal(lines: readonly PriceLine[], categoryId: string | null): number {
  return itemsTotal(categoryId === null ? lines : lines.filter((l) => l.categoryId === categoryId));
}

export function discountOf(lines: readonly PriceLine[], promo: Discount | null): number {
  if (!promo) return 0;
  const eligible = eligibleTotal(lines, promo.categoryId);
  return promo.type === "percent" ? Math.floor((eligible * promo.value) / 100) : Math.min(promo.value, eligible);
}

export interface QuoteInput {
  lines: readonly PriceLine[];
  /** Already checked by shop/promo.ts. */
  promo: Discount | null;
  delivery: DeliveryType;
  /** Settings: free Nova Poshta delivery from this sum after the discount; null = never. */
  freeDeliveryFrom: number | null;
}

export function quote({ lines, promo, delivery, freeDeliveryFrom }: QuoteInput): Totals {
  const items = itemsTotal(lines);
  const discount = discountOf(lines, promo);
  const toPay = items - discount;
  const left = delivery === "pickup" || freeDeliveryFrom === null ? null : Math.max(0, freeDeliveryFrom - toPay);
  const deliveryCost = delivery === "pickup" || left === 0 ? 0 : null;
  return { itemsTotal: items, discount, deliveryCost, total: toPay + (deliveryCost ?? 0), toFreeDelivery: left || null };
}

/** Price of 100 ml / 100 g; null for pieces. */
export function pricePer100(price: number, amount: number, unit: Unit): number | null {
  return unit === "pcs" || amount <= 0 ? null : Math.round((price * 100) / amount);
}

/** «−16%» on the old price; null when there is no discount. */
export function salePercent(price: number, oldPrice: number | null): number | null {
  if (oldPrice === null || oldPrice <= price) return null;
  return Math.round(((oldPrice - price) * 100) / oldPrice);
}

/**
 * Fingerprint of what the buyer agreed to pay: checkout refuses when it differs from the current one (E-02, E-03).
 * The order of the lines does not matter.
 */
export async function quoteHash(input: Pick<QuoteInput, "lines" | "delivery"> & { promoCode: string | null }, totals: Totals): Promise<string> {
  const lines = input.lines.map((l) => [l.variantId, l.price, l.qty] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const body = JSON.stringify([lines, input.promoCode, input.delivery, totals.discount, totals.deliveryCost, totals.total]);
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)));
}
