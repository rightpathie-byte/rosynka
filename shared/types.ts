// API types shared by the Worker and the Mini App, and the zod schemas of stored JSON and request bodies.
import { z } from "zod";
import { AUDIENCES, CANCEL_REASONS, CATEGORY_ICONS, DEMO_VIEWS, KB_SECTIONS, MAX_BROADCAST_TEXT, MAX_KB_TEXT, MAX_PHOTOS, MAX_QUESTION, MAX_STOCK, UNITS } from "./constants";
import type { Audience, DemoView, DialogStatus, ErrorCode, KbSection, Lang, Mode, OrderStatus, PaymentFailure, PaymentMethod, PaymentStatus, PromoReason, PromoType, Role, Unit } from "./constants";

export type {
  AdminSection,
  Audience,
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
  cartRemindOptIn: boolean;
  cartCount: number;
  /** Demo: a new one means the shop has been put back to its original data. */
  demoDay: string | null;
  /** Demo: «Хочете такий магазин?» — a Telegram username, or null when it is not set. */
  developer: string | null;
}

export const patchMeSchema = z
  .object({ lang: z.enum(["uk", "en"]), onboarded: z.literal(true), newsOptIn: z.boolean(), cartRemindOptIn: z.boolean() })
  .partial()
  .strict();
export type PatchMe = z.infer<typeof patchMeSchema>;

export interface CategoryDto {
  /** A photo of the category, if there is one. */
  image: string | null;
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
  /** The spreadsheet is behind (A-09); the owner sees it. */
  sheetsLate: boolean;
}

/** F-A10. */
export interface SheetsDto {
  /** Whom to share the spreadsheet with; null = the export is not set up on this server. */
  serviceEmail: string | null;
  url: string | null;
  /** One spreadsheet for all visitors. */
  demo: boolean;
  late: boolean;
  writtenAt: number | null;
}
export const sheetLinkSchema = z.object({ link: z.string().trim().min(1).max(300) });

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

/** A line of the owner's list of products. */
export interface AdminProductRow {
  id: string;
  categoryId: string;
  nameUk: string;
  nameEn: string;
  image: string | null;
  visible: boolean;
  /** The lowest price; `more` — there are others. */
  price: number;
  more: boolean;
  /** Pieces that can be sold, all variants together. */
  stock: number;
}

export interface AdminCategoryDto extends CategoryDto {
  products: number;
}

export interface AdminProductsDto {
  categories: AdminCategoryDto[];
  products: AdminProductRow[];
  /** Photos can be uploaded (MEDIA_CHAT_ID is set). */
  uploads: boolean;
}

export interface AdminVariantDto extends Omit<VariantDto, "reserved"> {
  reserved: number;
}

/** Everything the form edits; an English text may be empty here. */
export interface AdminProductDto {
  id: string;
  version: number;
  categoryId: string;
  nameUk: string;
  nameEn: string;
  shortUk: string;
  shortEn: string;
  descUk: string;
  descEn: string;
  usageUk: string;
  usageEn: string;
  cautionsUk: string;
  cautionsEn: string;
  ingredients: Ingredient[];
  skinTypes: number;
  concerns: number;
  badges: number;
  visible: boolean;
  images: string[];
  variants: AdminVariantDto[];
}

const MAX_PRICE = 100_000_00;
const saveVariantSchema = z
  .object({
    /** null = a new one. */
    id: z.string().max(64).nullable(),
    amount: z.number().int().min(1).max(100_000),
    unit: z.enum(UNITS),
    price: z.number().int().min(1).max(MAX_PRICE),
    oldPrice: z.number().int().max(MAX_PRICE).nullable(),
    stock: z.number().int().min(0).max(MAX_STOCK),
    /** The stock on the owner's screen when the form was opened; null = a new variant. */
    was: z.number().int().nullable(),
  })
  .refine((v) => v.oldPrice === null || v.oldPrice > v.price, { path: ["oldPrice"] });

export const saveProductSchema = z.object({
  /** null = a new product. */
  version: z.number().int().nullable(),
  categoryId: z.string().min(1).max(64),
  nameUk: text(120).min(1),
  nameEn: text(120),
  shortUk: text(300),
  shortEn: text(300),
  descUk: text(3000),
  descEn: text(3000),
  usageUk: text(2000),
  usageEn: text(2000),
  cautionsUk: text(1000),
  cautionsEn: text(1000),
  ingredients: z.array(ingredientSchema.refine((i) => i.name !== "", { path: ["name"] })).max(15),
  skinTypes: z.number().int().min(0).max(31),
  concerns: z.number().int().min(0).max(511),
  badges: z.number().int().min(0).max(3),
  visible: z.boolean(),
  images: z.array(z.string().max(200)).max(MAX_PHOTOS),
  variants: z.array(saveVariantSchema).min(1).max(12),
});
export type SaveProduct = z.infer<typeof saveProductSchema>;

export const visibleSchema = z.object({ visible: z.boolean() });
export const saveCategorySchema = z.object({ nameUk: text(40).min(1), nameEn: text(40), icon: z.enum(CATEGORY_ICONS) });
export type SaveCategory = z.infer<typeof saveCategorySchema>;
export const orderIdsSchema = z.object({ ids: z.array(z.string().max(64)).min(1).max(100) });

export interface AdminSettingsDto {
  name: string;
  settings: ShopSettings;
}

const inOrder = (h: { from: string; to: string }) => h.from < h.to;
/** Only what has changed: every field is saved by itself. */
export const patchSettingsSchema = z
  .object({ ...settingsSchema.shape, name: text(60).min(1) })
  .partial()
  .strict()
  .refine((s) => !s.managerHours || inOrder(s.managerHours), { path: ["managerHours"] })
  .refine((s) => !s.pickup || (inOrder(s.pickup.hours) && s.pickup.addressUk !== ""), { path: ["pickup"] })
  .refine((s) => Object.keys(s).length > 0);
export type PatchSettings = z.infer<typeof patchSettingsSchema>;

// ── Promo codes, banners, broadcasts, statistics (F-A5, F-A8, F-A9, F-A11) ──

const localDay = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

export interface AdminPromoDto {
  id: string;
  code: string;
  type: PromoType;
  value: number;
  minTotal: number | null;
  categoryId: string | null;
  /** The last day, "YYYY-MM-DD". */
  validUntil: string | null;
  expired: boolean;
  maxUses: number | null;
  oncePerCustomer: boolean;
  active: boolean;
  used: number;
  /** Orders with it, without the cancelled ones; kopiyky. */
  ordersTotal: number;
}

export const savePromoSchema = z
  .object({
    /** As it is stored: no spaces, capitals. */
    code: z.string().max(60).transform((s) => s.replace(/\s+/g, "").toUpperCase()).pipe(z.string().regex(/^[\p{L}\d_-]{2,20}$/u)),
    type: z.enum(["percent", "amount"]),
    value: z.number().int().min(1).max(MAX_PRICE),
    minTotal: z.number().int().min(1).max(MAX_PRICE).nullable(),
    categoryId: z.string().max(64).nullable(),
    validUntil: localDay.nullable(),
    maxUses: z.number().int().min(1).max(1_000_000).nullable(),
    oncePerCustomer: z.boolean(),
    active: z.boolean(),
  })
  .refine((p) => p.type === "amount" || p.value <= 90, { path: ["value"] });
export type SavePromo = z.input<typeof savePromoSchema>;

/** Screens a banner or a broadcast may open. */
export const linkSchema = z.string().max(120).regex(/^\/(?:|mia|catalog|(?:catalog|product)\/[\w:-]{1,96})$/);

export const saveBannerSchema = z.object({ image: z.string().max(200), titleUk: text(60).min(1), titleEn: text(60), link: linkSchema });
export type SaveBanner = z.infer<typeof saveBannerSchema>;

export const broadcastSchema = z.object({
  audience: z.enum(AUDIENCES),
  textUk: text(MAX_BROADCAST_TEXT).min(1),
  textEn: text(MAX_BROADCAST_TEXT),
  image: z.string().max(200).nullable(),
  button: z.object({ to: linkSchema, labelUk: text(40).min(1), labelEn: text(40) }).nullable(),
});
export type BroadcastForm = z.infer<typeof broadcastSchema>;

export interface BroadcastDto {
  id: string;
  textUk: string;
  audience: Audience;
  status: "sending" | "done";
  total: number;
  sent: number;
  failed: number;
  clicks: number;
  createdAt: number;
}

export interface BroadcastsDto {
  broadcasts: BroadcastDto[];
  people: Record<Audience, number>;
  /** When the next one is allowed; null = now. */
  nextAt: number | null;
  demo: boolean;
  uploads: boolean;
}

export interface StatsDto {
  orders: number;
  revenue: number;
  average: number;
  /** Share of the orders paid online, 0…100. */
  online: number;
  days: { date: string; revenue: number; orders: number }[];
  top: { productId: string; nameUk: string; nameEn: string; qty: number; revenue: number }[];
  mia: { dialogs: number; handed: number };
}

// ── Mia (F-AI1, F-A6, F-A7) ──

/** A product under an answer and the variant that is meant. */
export interface MiaPick {
  productId: string;
  variantId: string;
}

/** What the chat was opened from. */
export const contextSchema = z.object({ type: z.enum(["product", "order"]), id: z.string().min(1).max(64) });
export type MiaContext = z.infer<typeof contextSchema>;

export const chatSchema = z.object({ text: z.string().trim().min(1).max(MAX_QUESTION * 4), context: contextSchema.optional() });

/** `question` — the one Mia has just failed to answer. */
export const handoverSchema = z.object({ question: z.string().trim().min(1).max(MAX_QUESTION).optional() });

export interface MiaMessageDto {
  id: string;
  /** system = «{manager} на зв'язку». */
  role: "user" | "assistant" | "manager" | "system";
  text: string;
  picks: MiaPick[];
  at: number;
}

export interface MiaDialogDto {
  status: DialogStatus;
  messages: MiaMessageDto[];
  /** The products of all picks, as they are now. */
  products: CardDto[];
  /** Questions left today. */
  left: number;
}

/** Events of POST /ai/chat (07-ai §3.3). */
export interface MiaEvents {
  status: { status: "searching" };
  delta: { text: string };
  replace: { text: string };
  products: { products: CardDto[]; picks: MiaPick[] };
  handover: { text: string | null; left: number };
  done: { status: DialogStatus; messageId?: string; left?: number; answer?: "answered" | "unknown" | "refused" | "handover" };
  error: { code: ErrorCode };
}

export interface KbArticleDto {
  id: string;
  section: KbSection;
  titleUk: string;
  titleEn: string;
  bodyUk: string;
  bodyEn: string;
  visible: boolean;
  version: number;
}
export interface AdminKbDto {
  articles: KbArticleDto[];
}

const kbFields = {
  section: z.enum(KB_SECTIONS),
  titleUk: text(120).min(1),
  titleEn: text(120),
  bodyUk: text(MAX_KB_TEXT).min(1),
  bodyEn: text(MAX_KB_TEXT),
  visible: z.boolean(),
};
/** `answers` — the key of the question Mia did not know. */
export const saveKbSchema = z.object({ ...kbFields, version: z.number().int().optional(), answers: z.string().max(400).optional() });
export type SaveKb = z.infer<typeof saveKbSchema>;
export const testKbSchema = z.object({ question: z.string().trim().min(2).max(MAX_QUESTION), draft: z.object({ ...kbFields, id: z.string().max(64).nullable() }).nullable() });

export interface AdminDialogRow {
  id: string;
  name: string;
  status: DialogStatus;
  lastText: string | null;
  lastAt: number;
}
export interface AdminDialogDto extends Pick<MiaDialogDto, "status" | "messages" | "products"> {
  id: string;
  name: string;
  username: string | null;
  lang: Lang;
  /** The demo's made-up chat: nobody would read an answer. */
  example: boolean;
}
export const replySchema = z.object({ text: z.string().trim().min(1).max(3000) });

export interface UnknownDto {
  key: string;
  sample: string;
  count: number;
  lastAt: number;
}

export interface TeamDto {
  members: { tgId: number; name: string; username: string | null; role: Role; you: boolean }[];
  /** Not in the demo: there everybody has a shop of their own. */
  canInvite: boolean;
}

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
