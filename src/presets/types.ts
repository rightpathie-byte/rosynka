import type { ShopSettings } from "../../shared/types";
import type { Banner, Category, KbArticle, Product, PromoCode } from "../data/types";

/** A ready-made shop: the demo reads it from code, production starts from its copy in D1. */
export interface Preset {
  id: string;
  name: string;
  settings: ShopSettings;
  categories: Category[];
  /** Photos of its own categories, by id; a category made by a shop has its icon. */
  covers: Readonly<Record<string, string>>;
  products: Product[];
  promos: PromoCode[];
  banners: Banner[];
  kb: KbArticle[];
}
