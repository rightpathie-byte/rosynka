// Reads everything a cart needs and builds it (shop/cart.ts).
import type { CartDto, DeliveryType } from "../../shared/types";
import { parseSettings } from "../../shared/types";
import type { Db } from "../db/client";
import { getCart, type CartWithItems } from "../db/repos/carts";
import { customerPromoUses } from "../db/repos/content";
import type { Customer, Tenant } from "../db/schema";
import { buildCart } from "../shop/cart";
import type { DataSource } from "./source";
import type { PromoCode } from "./types";

export interface LoadedCart {
  /** null = the buyer has never put anything into it. */
  stored: CartWithItems | null;
  cart: CartDto;
  /** The shop's code behind the one in the cart. */
  promo: PromoCode | null;
}

export async function loadCart(db: Db, source: DataSource, tenant: Tenant, customer: Customer | null, now: number, delivery: DeliveryType = "nova_poshta"): Promise<LoadedCart> {
  const stored = customer && (await getCart(db, tenant.id, customer.id));
  const lines = stored?.items ?? [];
  const code = stored?.promoCode ?? null;
  const [catalog, promos] = await Promise.all([
    lines.length > 0 ? source.catalog(tenant, lines.map((l) => l.variantId)) : { categories: [], products: [] },
    code ? source.promos(tenant) : [],
  ]);
  const found = promos.find((p) => p.code === code) ?? null;
  const customerUses = found?.oncePerCustomer && customer ? await customerPromoUses(db, tenant.id, found.id, customer.id) : 0;
  const { freeDeliveryFrom } = parseSettings(tenant.settings);
  const cart = buildCart({ lines, catalog, promo: code ? { code, found, customerUses } : null, delivery, freeDeliveryFrom, now });
  return { stored, cart, promo: found };
}
