// Lists and limits shared by the Worker and the Mini App. No zod here: the Mini App imports values from this file.

export const LANGS = ["uk", "en"] as const;
export type Lang = (typeof LANGS)[number];

export type Mode = "demo" | "production";

/** Status of one payment attempt (docs/08-payments.md). */
export type PaymentStatus = "created" | "processing" | "success" | "failure" | "expired" | "reversed";

/** Why a payment did not go through (E-04a): no money · the bank · the buyer · the payment page did not open. */
export type PaymentFailure = "funds" | "declined" | "cancelled" | "page";

/** API error codes (docs/06-architecture.md §7.1). */
export const ERROR_CODES = [
  "UNAUTHORIZED",
  "INIT_DATA_EXPIRED",
  "FORBIDDEN",
  "OWNER_ONLY",
  "NOT_FOUND",
  "VALIDATION",
  "OUT_OF_STOCK",
  "PRICE_CHANGED",
  "PROMO_INVALID",
  "ORDER_NOT_CANCELLABLE",
  "PAYMENT_FAILED",
  "VERSION_CONFLICT",
  "AI_LIMIT_USER",
  "AI_LIMIT_SHOP",
  "AI_UNAVAILABLE",
  "NP_UNAVAILABLE",
  "BROADCAST_TOO_SOON",
  "RATE_LIMITED",
  "DEMO_LIMIT",
  "DEMO_FULL",
  "INTERNAL",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

// ── Shop ─────────────────────────────────────────────────────────────────────

/** Team roles (02-prd §6.3). A buyer is anyone without a membership. */
export const ROLES = ["owner", "manager"] as const;
export type Role = (typeof ROLES)[number];

/** Demo: whose eyes the visitor looks through (F-A1). */
export const DEMO_VIEWS = ["buyer", "owner", "manager"] as const;
export type DemoView = (typeof DEMO_VIEWS)[number];

/** Admin sections and the lowest role that may use them (02-prd §6.3). */
export const SECTION_ROLE = {
  orders: "manager",
  stock: "manager",
  dialogs: "manager",
  products: "owner",
  promos: "owner",
  kb: "owner",
  broadcasts: "owner",
  stats: "owner",
  sheets: "owner",
  settings: "owner",
  team: "owner",
} as const satisfies Record<string, Role>;
export type AdminSection = keyof typeof SECTION_ROLE;

/** Order of the list = bit of `products.skin_types`. Append only. */
export const SKIN_TYPES = ["dry", "normal", "combination", "oily", "sensitive"] as const;
export type SkinType = (typeof SKIN_TYPES)[number];

/** Order of the list = bit of `products.concerns`. Append only. */
export const CONCERNS = ["dehydration", "dryness", "redness", "breakouts", "pores", "dullness", "pigmentation", "wrinkles", "puffiness"] as const;
export type Concern = (typeof CONCERNS)[number];

/** Order of the list = bit of `products.badges`. «Знижка» is not a badge: it follows from the old price. */
export const BADGES = ["hit", "new"] as const;
export type Badge = (typeof BADGES)[number];

/** Parts of the shop a demo copies to D1 separately (06-architecture §5); order = bit of `tenants.materialized`. */
export const SHOP_SECTIONS = ["products", "kb", "promos", "banners"] as const;
export type ShopSection = (typeof SHOP_SECTIONS)[number];

/** Set of list members → bit mask. */
export function toMask<T extends string>(list: readonly T[], members: readonly T[]): number {
  return members.reduce((mask, m) => mask | (1 << list.indexOf(m)), 0);
}

export function inMask<T extends string>(list: readonly T[], mask: number, member: T): boolean {
  return (mask & (1 << list.indexOf(member))) !== 0;
}

/** Bit mask → members, in list order. */
export function fromMask<T extends string>(list: readonly T[], mask: number): T[] {
  return list.filter((m) => inMask(list, mask, m));
}

export const UNITS = ["ml", "g", "pcs"] as const;
export type Unit = (typeof UNITS)[number];

export const KB_SECTIONS = ["delivery", "payment", "returns", "warranty", "care", "about", "offers"] as const;
export type KbSection = (typeof KB_SECTIONS)[number];

/** 02-prd §5. */
export const ORDER_STATUSES = ["pending_payment", "new", "confirmed", "shipped", "completed", "cancelled", "expired"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type PaymentMethod = "online" | "cod";
export type DeliveryType = "nova_poshta" | "pickup";
export type PromoType = "percent" | "amount";
export type DialogStatus = "ai" | "waiting_human" | "human";

/** Why a promo code was refused (F-B3). */
export type PromoReason = "not_found" | "inactive" | "expired" | "exhausted" | "already_used" | "category" | "min_total";

/** D-ADM-CANCEL; a fourth choice is «other:<text>». */
export const CANCEL_REASONS = ["request", "out_of_stock", "no_contact"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** A tracking number of Nova Poshta (D-SHIP). */
export const TTN = /^\d{14}$/;

/** «Залишилось N» is shown at this many and fewer (A-03). */
export const LOW_STOCK = 3;
/** The most pieces of one variant in the stock. */
export const MAX_STOCK = 99_999;
/** The most pieces of one variant in a cart. */
export const MAX_QTY = 99;

/** Widths made by scripts/optimize-media.ts. */
export const MEDIA_WIDTHS = [1600, 800, 400, 160] as const;
export type MediaWidth = (typeof MEDIA_WIDTHS)[number];

/** Static photo: stored without width and extension ("/media/rosynka/p_barrier-hero") → its file. */
export function staticImage(src: string, width: MediaWidth): string {
  return `${src}-${width}.webp`;
}
