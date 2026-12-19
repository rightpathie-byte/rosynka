// Is a promo code good for this cart (B-07, F-B3)? Pure: the caller reads the code and its uses.
import type { PromoCode } from "../data/types";
import { eligibleTotal, itemsTotal, type Discount, type PriceLine } from "./pricing";

/** « welcome10 » = «WELCOME10». Codes are stored in this form. */
export function normalizeCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

export interface PromoContext {
  lines: readonly PriceLine[];
  now: number;
  /** Orders of this buyer that already used the code. */
  customerUses: number;
}

/** `reason` is one of PromoReason (shared/constants.ts). */
export type PromoRefusal =
  | { ok: false; reason: "not_found" | "inactive" | "exhausted" | "already_used" }
  | { ok: false; reason: "expired"; validUntil: number }
  | { ok: false; reason: "category"; categoryId: string }
  /** `amount` = how much more to add. */
  | { ok: false; reason: "min_total"; minTotal: number; amount: number };

export type PromoResult = { ok: true; code: string; discount: Discount } | PromoRefusal;

/** Reasons the buyer can't change come first; «додайте ще…» is the last one. */
export function checkPromo(promo: PromoCode | null | undefined, { lines, now, customerUses }: PromoContext): PromoResult {
  if (!promo) return { ok: false, reason: "not_found" };
  if (!promo.active) return { ok: false, reason: "inactive" };
  if (promo.validUntil !== null && now > promo.validUntil) return { ok: false, reason: "expired", validUntil: promo.validUntil };
  if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) return { ok: false, reason: "exhausted" };
  if (promo.oncePerCustomer && customerUses > 0) return { ok: false, reason: "already_used" };
  if (promo.categoryId !== null && eligibleTotal(lines, promo.categoryId) === 0) return { ok: false, reason: "category", categoryId: promo.categoryId };
  const total = itemsTotal(lines);
  if (promo.minTotal !== null && total < promo.minTotal) return { ok: false, reason: "min_total", minTotal: promo.minTotal, amount: promo.minTotal - total };
  return { ok: true, code: promo.code, discount: { type: promo.type, value: promo.value, categoryId: promo.categoryId } };
}
