// API types shared by the Worker and the Mini App, and the zod schemas of stored JSON and request bodies.
import { z } from "zod";
import { CANCEL_REASONS, DEMO_VIEWS, MAX_STOCK } from "./constants";
import type { DemoView, ErrorCode, Lang, Mode, OrderStatus, PaymentFailure, PaymentMethod, PaymentStatus, PromoReason, Role, Unit } from "./constants";

export type {
  AdminSection,
  Badge,
  Concern,
  DeliveryType,
  DemoView,
  DialogStatus,
  ErrorCode,
  KbSection,
  Lang,
  Mode,
  OrderStatus,
  PaymentFailure,
  PaymentMethod,
  PaymentStatus,
  PromoReason,
  PromoType,
  Role,
  ShopSection,
  SkinType,
  Unit,
} from "./constants";

export interface ApiErrorBody {
  error: { code: ErrorCode; details?: Record<string, unknown> };
}

// ── Shop settings (tenants.settings, 02-prd §4) ──────────────────────────────

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.object({ from: timeOfDay, to: timeOfDay });
const text = (max: number) => z.string().trim().max(max);

export const settingsSchema = z.object({
  descriptionUk: text(500),
  descriptionEn: text(500),
  contacts: z.object({ phone: text(20), telegram: text(40), instagram: text(40) }),
  /** When a manager answers. */
  managerHours: hours,
  /** null = no pickup. */
  pickup: z.object({ addressUk: text(160), addressEn: text(160), hours }).nullable(),
  /** Kopiyky; null = delivery is never free. */
  freeDeliveryFrom: z.number().int().positive().nullable(),
  codEnabled: z.boolean(),
  /** Minutes an unpaid online order keeps its stock. */
  holdMin: z.number().int().min(5).max(120),
  cartReminder: z.boolean(),
  /** Questions to Mia per buyer a day. */
  aiDailyLimit: z.number().int().min(1).max(200),
});
export type ShopSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: ShopSettings = {
  descriptionUk: "",
  descriptionEn: "",
  contacts: { phone: "", telegram: "", instagram: "" },
  managerHours: { from: "09:00", to: "20:00" },
  pickup: null,
  freeDeliveryFrom: 150_000,
  codEnabled: true,
  holdMin: 15,
  cartReminder: true,
  aiDailyLimit: 30,
};

/** Stored settings; a missing or broken field falls back to its default, so a new field needs no migration. */
export function parseSettings(json: string | null | undefined): ShopSettings {
  let raw: unknown;
  try {
    raw = JSON.parse(json ?? "{}");
  } catch {
    raw = {};
  }
  const stored = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof ShopSettings)[]) {
    const one = settingsSchema.shape[key].safeParse(stored[key]);
    if (one.success) merged[key] = one.data;
  }
  return merged as ShopSettings;
}

// ── Stored JSON ──────────────────────────────────────────────────────────────

/** products.ingredients: key components with what they do (not the full INCI list). `name` is the Ukrainian one. */
export const ingredientSchema = z.object({ name: text(80), name_en: text(80), role_uk: text(160), role_en: text(160) });
export type Ingredient = z.infer<typeof ingredientSchema>;

/** orders.delivery. `ref` = Nova Poshta's id; absent when the buyer typed the place by hand (E-14). */
export const deliverySchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("nova_poshta"),
    city: z.object({ ref: z.string().optional(), name: text(120) }),
    warehouse: z.object({ ref: z.string().optional(), name: text(200) }),
  }),
  z.object({ type: z.literal("pickup") }),
]);
export type Delivery = z.infer<typeof deliverySchema>;

// ── API of the Mini App (06-architecture §7.2) ───────────────────────────────

export interface MeDto {
  firstName: string;
  lang: Lang;
  mode: Mode;
  /** null = a buyer. */
  role: Role | null;
  /** May open the admin part: a member of the team, or any visitor of the demo. */
  staff: boolean;
  /** Demo: whose eyes the visitor looks through; null in production. */
  demoView: DemoView | null;
  shopName: string;
  onboarded: boolean;
  newsOptIn: boolean;
  cartCount: number;
  /** Demo: «Хочете такий магазин?» — a Telegram username, or null when it is not set. */
  developer: string | null;
}

export const patchMeSchema = z
  .object({ lang: z.enum(["uk", "en"]), onboarded: z.literal(true), newsOptIn: z.boolean() })
  .partial()
  .strict();
export type PatchMe = z.infer<typeof patchMeSchema>;

export interface CategoryDto {
  id: string;
  nameUk: string;
  nameEn: string;
  icon: string;
  /** Token of the pad under its photos: "c1" … "c6". */
  tint: string;
}

export interface VariantDto {
  id: string;
  labelUk: string;
  labelEn: string;
  amount: number;
  unit: Unit;
  price: number;
  oldPrice: number | null;
  /** What can be bought now. `reserved` is always 0: other people's reserves are already taken away. */
  stock: number;
  reserved: 0;
}

/** A product of the list: enough for cards, search and filters without another request. */
export interface CardDto {
  id: string;
  categoryId: string;
  nameUk: string;
  nameEn: string;
  image: string | null;
  skinTypes: number;
  concerns: number;
  badges: number;
  popularity: number;
  sort: number;
  searchText: string;
  variants: VariantDto[];
}

export interface CatalogDto {
  categories: CategoryDto[];
  products: CardDto[];
}

export interface ProductDto extends CardDto {
  shortUk: string;
  shortEn: string;
  descUk: string;
  descEn: string;
  usageUk: string;
  usageEn: string;
  cautionsUk: string | null;
  cautionsEn: string | null;
  ingredients: Ingredient[];
  images: string[];
}

export interface BannerDto {
  id: string;
  image: string;
  titleUk: string;
  titleEn: string;
  link: string;
}

export interface ShopDto {
  name: string;
  categories: CategoryDto[];
  banners: BannerDto[];
  hits: CardDto[];
  fresh: CardDto[];
  settings: Pick<ShopSettings, "descriptionUk" | "descriptionEn" | "contacts" | "managerHours" | "pickup" | "freeDeliveryFrom">;
  payments: { online: boolean; cod: boolean };
}

// ── Cart and checkout ────────────────────────────────────────────────────────

/** ok · short (fewer left than wanted) · sold_out · gone (hidden or deleted, not counted: E-18). */
export type LineState = "ok" | "short" | "sold_out" | "gone";

export interface CartLineDto {
  variantId: string;
  productId: string;
  categoryId: string;
  nameUk: string;
  nameEn: string;
  labelUk: string;
  labelEn: string;
  image: string | null;
  price: number;
  oldPrice: number | null;
  qty: number;
  available: number;
  state: LineState;
}

/** Why a code does not work, with what the text needs (F-B3). */
export interface PromoProblem {
  reason: PromoReason;
  validUntil?: number;
  minTotal?: number;
  amount?: number;
  categoryId?: string;
}

export interface TotalsDto {
  itemsTotal: number;
  discount: number;
  deliveryCost: number | null;
  total: number;
  toFreeDelivery: number | null;
}

export interface CartDto {
  items: CartLineDto[];
  /** Pieces, without lines that are gone. */
  count: number;
  promo: { code: string; problem: PromoProblem | null } | null;
  totals: TotalsDto;
}

export const cartItemSchema = z.object({ qty: z.number().int().min(0).max(99) });
export const promoSchema = z.object({ code: z.string().trim().min(1).max(32) });

const deliveryType = z.enum(["nova_poshta", "pickup"]);
export const quoteSchema = z.object({ delivery: deliveryType });

export interface QuoteDto {
  cart: CartDto;
  hash: string;
  /** Calendar days "YYYY-MM-DD"; null for pickup. */
  eta: { from: string; to: string } | null;
  /** The last order's contact and delivery (CK-08), or the Telegram name. */
  contact: { name: string; phone: string };
  lastDelivery: Delivery | null;
}

export const checkoutSchema = z.object({
  contact: z.object({ name: z.string().trim().min(2).max(80), phone: z.string().regex(/^\+380\d{9}$/) }),
  delivery: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("nova_poshta"),
      city: z.object({ ref: z.string().max(64).optional(), name: z.string().trim().min(2).max(120) }),
      warehouse: z.object({ ref: z.string().max(64).optional(), name: z.string().trim().min(1).max(200) }),
    }),
    z.object({ type: z.literal("pickup") }),
  ]),
  payment: z.enum(["online", "cod"]),
  comment: z.string().trim().max(500).nullish(),
  quoteHash: z.string().min(1).max(64),
  /** Prices on the buyer's screen: the answer about a changed one shows the old price too. */
  seen: z.array(z.object({ variantId: z.string().max(64), price: z.number().int() })).max(100),
});
export type CheckoutBody = z.infer<typeof checkoutSchema>;

export interface PriceChange {
  variantId: string;
  nameUk: string;
  nameEn: string;
  old: number;
  new: number;
}

// ── Orders ───────────────────────────────────────────────────────────────────

export interface OrderItemDto {
  variantId: string;
  productId: string;
  nameUk: string;
  nameEn: string;
  labelUk: string;
  labelEn: string;
  price: number;
  qty: number;
  image: string | null;
}

export interface OrderDto {
  id: string;
  no: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  itemsTotal: number;
  discount: number;
  deliveryCost: number | null;
  total: number;
  promoCode: string | null;
  contactName: string;
  phone: string;
  delivery: Delivery;
  comment: string | null;
  ttn: string | null;
  cancelReason: string | null;
  holdUntil: number | null;
  createdAt: number;
  items: OrderItemDto[];
}

export interface OrderDetailsDto extends OrderDto {
  events: { status: OrderStatus; at: number }[];
  /** The order has been paid by card: cancelling it returns the money. */
  paid: boolean;
}

/** What S-PAY-WAIT asks every 3 s. */
export interface PaymentStateDto {
  status: OrderStatus;
  /** How long the goods are still held; 0 = not any more. */
  holdLeftMs: number;
  payment: PaymentStatus | null;
  failure: PaymentFailure | null;
  /** When it failed: tells a new refusal from the one the buyer has already seen. */
  failedAt: number | null;
  /** The page of the invoice that can still be paid. */
  pageUrl: string | null;
  canPayOnDelivery: boolean;
}

/** `payUrl` — where to pay an online order; null = the payment page did not open, try again. */
export interface CheckoutDto {
  order: OrderDto;
  payUrl: string | null;
}

/** T-REORDER-DIFF: what is not as it was. */
export interface ReorderDto {
  added: number;
  of: number;
  soldOut: { nameUk: string; nameEn: string }[];
  prices: PriceChange[];
  cart: CartDto;
}

// ── Admin (06-architecture §7.4) ─────────────────────────────────────────────

export const demoViewSchema = z.object({ view: z.enum(DEMO_VIEWS) });

export interface AdminHomeDto {
  /** «Чекає на вас». */
  waiting: { orders: number; questions: number; low: number };
  /** For the owner only. */
  today: { orders: number; revenue: number; average: number } | null;
}

/** A line of the list. */
export interface AdminOrderRow {
  id: string;
  no: number;
  status: OrderStatus;
  contactName: string;
  total: number;
  /** Pieces. */
  count: number;
  createdAt: number;
}

export interface AdminOrdersDto {
  orders: AdminOrderRow[];
  next: string | null;
  /** How many orders there are in every status; none = no key. */
  counts: Partial<Record<OrderStatus, number>>;
}

export interface AdminOrderDto extends OrderDto {
  version: number;
  paid: boolean;
  /** The money after a cancellation; null = nothing to return. */
  refund: "pending" | "done" | "failed" | null;
  /** The buyer's Telegram username, if there is one. */
  username: string | null;
  /** `by` — who of the team did it; null = the buyer or the shop itself. */
  events: { status: OrderStatus; at: number; by: string | null }[];
}

export const moveOrderSchema = z.object({
  to: z.enum(["confirmed", "shipped", "completed", "cancelled"]),
  ttn: z.string().max(40).optional(),
  reason: z.union([z.enum(CANCEL_REASONS), z.string().regex(/^other:\s*\S[\s\S]{0,199}$/)]).optional(),
  version: z.number().int(),
});

export interface StockRowDto {
  variantId: string;
  productId: string;
  nameUk: string;
  nameEn: string;
  labelUk: string;
  labelEn: string;
  image: string | null;
  categoryId: string;
  visible: boolean;
  stock: number;
  reserved: number;
}

/** `was` — the number on the manager's screen: a sale made meanwhile is not overwritten. */
export const setStockSchema = z.object({ stock: z.number().int().min(0).max(MAX_STOCK), was: z.number().int() });

// ── Nova Poshta ──────────────────────────────────────────────────────────────

export interface CityDto {
  ref: string;
  name: string;
}

export interface WarehouseDto {
  ref: string;
  name: string;
  address: string;
  type: "branch" | "locker";
  number: string;
  /** Kilograms; null = no limit stated. */
  maxWeight: number | null;
}
