// The cart as the buyer sees it (B-07): stored lines + the catalog of this moment → states, sums, promo code. Pure.
import type { CartDto, CartLineDto, DeliveryType, LineState, PromoProblem } from "../../shared/types";
import type { Catalog, PromoCode } from "../data/types";
import { quote, type Discount, type PriceLine } from "./pricing";
import { checkPromo } from "./promo";
import { available } from "./stock";

export interface CartInput {
  lines: readonly { variantId: string; qty: number }[];
  catalog: Pick<Catalog, "products">;
  /** The code in the cart; `found` is null when the shop has no such code any more. */
  promo: { code: string; found: PromoCode | null; customerUses: number } | null;
  delivery: DeliveryType;
  freeDeliveryFrom: number | null;
  now: number;
}

/** Lines that count: everything the shop still sells. */
export const counted = (items: readonly CartLineDto[]): CartLineDto[] => items.filter((i) => i.state !== "gone");

export function buildCart({ lines, catalog, promo, delivery, freeDeliveryFrom, now }: CartInput): CartDto {
  const byVariant = new Map(catalog.products.flatMap((p) => p.variants.map((v) => [v.id, { p, v }] as const)));
  const items = lines.flatMap(({ variantId, qty }): CartLineDto[] => {
    const found = byVariant.get(variantId);
    // A deleted variant has no name left to show.
    if (!found) return [];
    const { p, v } = found;
    const left = available(v);
    const state: LineState = !p.visible ? "gone" : left === 0 ? "sold_out" : left < qty ? "short" : "ok";
    return [
      {
        variantId,
        productId: p.id,
        categoryId: p.categoryId,
        nameUk: p.nameUk,
        nameEn: p.nameEn,
        labelUk: v.labelUk,
        labelEn: v.labelEn,
        image: p.images[0]?.src ?? null,
        price: v.price,
        oldPrice: v.oldPrice,
        qty,
        available: left,
        state,
      },
    ];
  });

  const priced: PriceLine[] = counted(items);
  let discount: Discount | null = null;
  let problem: PromoProblem | null = null;
  if (promo && priced.length > 0) {
    const r = checkPromo(promo.found, { lines: priced, now, customerUses: promo.customerUses });
    if (r.ok) discount = r.discount;
    else {
      const { ok: _, ...why } = r;
      problem = why;
    }
  }
  return {
    items,
    count: priced.reduce((n, l) => n + l.qty, 0),
    promo: promo && { code: promo.code, problem },
    totals: quote({ lines: priced, promo: discount, delivery, freeDeliveryFrom }),
  };
}
