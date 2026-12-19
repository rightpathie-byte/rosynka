// Filters and sorting of the catalog (B-03): everything on the phone, without requests. Pure.
import { BADGES, CONCERNS, inMask, SKIN_TYPES, type Concern, type SkinType } from "../../../shared/constants";
import type { CardDto, VariantDto } from "../../../shared/types";
import { available } from "../../../src/shop/stock";

export type Sort = "popular" | "cheap" | "dear" | "new";
export const SORTS: readonly Sort[] = ["popular", "cheap", "dear", "new"];

export interface Filters {
  category: string | null;
  skin: SkinType[];
  concerns: Concern[];
  /** Kopiyky. */
  priceFrom: number | null;
  priceTo: number | null;
  inStock: boolean;
  sort: Sort;
}

export const NO_FILTERS: Filters = { category: null, skin: [], concerns: [], priceFrom: null, priceTo: null, inStock: false, sort: "popular" };

/** The variant a card shows and adds: the first one that can be bought. */
export const cardVariant = (p: Pick<CardDto, "variants">): VariantDto => p.variants.find((v) => available(v) > 0) ?? p.variants[0]!;

/** How many groups are switched on («Фільтри · N»). The category has its own chips on the screen. */
export function countFilters(f: Filters): number {
  return Number(f.skin.length > 0) + Number(f.concerns.length > 0) + Number(f.priceFrom !== null || f.priceTo !== null) + Number(f.inStock);
}

/** Inside a group — any of the chosen, between the groups — all of them. */
export function applyFilters(products: readonly CardDto[], f: Filters): CardDto[] {
  const found = products.filter(
    (p) =>
      (f.category === null || p.categoryId === f.category) &&
      (f.skin.length === 0 || f.skin.some((s) => inMask(SKIN_TYPES, p.skinTypes, s))) &&
      (f.concerns.length === 0 || f.concerns.some((c) => inMask(CONCERNS, p.concerns, c))) &&
      p.variants.some((v) => (f.priceFrom === null || v.price >= f.priceFrom) && (f.priceTo === null || v.price <= f.priceTo) && (!f.inStock || available(v) > 0)),
  );
  const cost = (p: CardDto) => cardVariant(p).price;
  const popular = (a: CardDto, b: CardDto) => b.popularity - a.popularity || a.sort - b.sort;
  const isNew = (p: CardDto) => Number(inMask(BADGES, p.badges, "new"));
  const order: Record<Sort, (a: CardDto, b: CardDto) => number> = {
    popular,
    cheap: (a, b) => cost(a) - cost(b) || popular(a, b),
    dear: (a, b) => cost(b) - cost(a) || popular(a, b),
    new: (a, b) => isNew(b) - isNew(a) || popular(a, b),
  };
  return found.sort(order[f.sort]);
}
