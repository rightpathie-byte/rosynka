// A refused promo code in words (F-B3).
import type { CategoryDto, PromoProblem } from "../../../shared/types";
import type { T } from "../texts";
import { date, local, price } from "./format";

export function promoText(p: PromoProblem, categories: readonly CategoryDto[], t: T): string {
  switch (p.reason) {
    case "expired":
      return t("promo.expired", { date: p.validUntil ? date(p.validUntil, t.lang) : "" });
    case "min_total":
      return t("promo.min_total", { min: price(p.minTotal ?? 0, t.lang), amount: price(p.amount ?? 0, t.lang) });
    case "category": {
      const c = categories.find((x) => x.id === p.categoryId);
      return t("promo.category", { category: c ? local(c, "name", t.lang) : "" });
    }
    default:
      return t(`promo.${p.reason}`);
  }
}
