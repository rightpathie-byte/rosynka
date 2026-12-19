// What DataSource returns. Rows of D1 and items of a preset have the same shape, so the rest of the code can't tell
// where they came from.
import type { Ingredient, OrderStatus, PaymentMethod } from "../../shared/types";
import type { AiDialog, banners, categories, kbArticles, Order, OrderItem, productImages, products, promoCodes, variants } from "../db/schema";

/** A row without its tenant: the same item in D1 and in the preset. */
type Item<T> = Omit<T, "tenantId">;

export type Category = Item<typeof categories.$inferSelect>;
export type ProductImage = Item<typeof productImages.$inferSelect>;
export type Variant = Item<typeof variants.$inferSelect>;
export type Banner = Item<typeof banners.$inferSelect>;
export type PromoCode = Item<typeof promoCodes.$inferSelect>;
export type KbArticle = Item<typeof kbArticles.$inferSelect>;

export interface Product extends Omit<Item<typeof products.$inferSelect>, "ingredients"> {
  ingredients: Ingredient[];
  /** By `sort`; the first one is the main photo. */
  images: ProductImage[];
  variants: Variant[];
}

/** A product of the list: without the long texts that only the product screen and Mia need. */
export type CatalogProduct = Omit<Product, "descUk" | "descEn" | "usageUk" | "usageEn" | "ingredients" | "cautionsUk" | "cautionsEn">;

/** The whole catalog, hidden products included: buyer routes filter by `visible`. */
export interface Catalog {
  categories: Category[];
  products: CatalogProduct[];
}

export type { StockLevel } from "../shop/stock";

/** Moments, unix ms: from ≤ t < to. */
export interface TimeRange {
  from: number;
  to: number;
}

export interface OrderFilter {
  status?: OrderStatus | readonly OrderStatus[];
  /** Number, name or phone (A-01). */
  q?: string;
  /** `next` of the previous page. */
  cursor?: string;
  limit?: number;
}

export interface AdminOrder extends Order {
  items: OrderItem[];
}

export interface OrderPage {
  orders: AdminOrder[];
  next: string | null;
}

/** Raw material of shop/stats.ts (stage 7). */
export interface StatsInputs {
  orders: { id: string; status: OrderStatus; paymentMethod: PaymentMethod; total: number; createdAt: number }[];
  items: { orderId: string; productId: string; nameUk: string; nameEn: string; qty: number; price: number }[];
  dialogs: { total: number; handedOver: number };
}

export interface DialogFilter {
  tab?: "all" | "handover" | "unknown";
  /** Only dialogs with a message since this moment («Сьогодні»). */
  since?: number;
  limit?: number;
}

export interface AdminDialog extends AiDialog {
  customerName: string;
  lastText: string | null;
}
