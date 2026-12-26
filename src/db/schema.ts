// Drizzle schema = docs/06-architecture.md §6.1. Moments: unix ms UTC. Money: kopiyky. Every change is a NEW migration.
//
// - Every shop table has `tenant_id`. Global on purpose: users, bot_state (a person, not a shop), daily_stats,
//   payment_events (provider events), ai_cache (its `scope` is a preset or a tenant).
// - Catalog ids are the same in every sandbox ("p_barrier"), so the key of the preset's tables is (tenant_id, id).
// - Foreign keys only to tenants, users, customers and orders: in the demo the catalog lives in the
//   preset's code, so an order may point at a product that is not in D1.
// - Each index is one more written row (§5). Think before adding one.
import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Audience, DemoView, DialogStatus, KbSection, Mode, OrderStatus, PaymentFailure, PaymentMethod, PaymentStatus, PromoType, Role, Unit } from "../../shared/types";

const bool = (name: string) => integer(name, { mode: "boolean" });
const tenantId = () =>
  text("tenant_id")
    .notNull()
    .references(() => tenants.id);

/** ST-05 (decision 38): the database itself refuses to sell or hold more than there is. */
const stockCheck = (name: string, t: { stock: AnySQLiteColumn; reserved: AnySQLiteColumn }) =>
  check(name, sql`${t.stock} >= 0 AND ${t.reserved} >= 0 AND ${t.reserved} <= ${t.stock}`);

// ── Core ─────────────────────────────────────────────────────────────────────

export const tenants = sqliteTable(
  "tenants",
  {
    id: text("id").primaryKey(),
    mode: text("mode").$type<Mode>().notNull(),
    /** Demo: the visitor. Production: null (owners are memberships). */
    ownerTgId: integer("owner_tg_id"),
    preset: text("preset").notNull(),
    name: text("name").notNull(),
    /** JSON, settingsSchema (shared/types.ts). */
    settings: text("settings").notNull(),
    /** Bit mask of SHOP_SECTIONS that live in D1. Production: all of them. */
    materialized: integer("materialized").notNull().default(0),
    /** Demo: seed of the synthetic orders. */
    seed: integer("seed").notNull(),
    /** Demo: the demo day (from 04:00 Kyiv) of the last reset. */
    demoDay: text("demo_day"),
    demoView: text("demo_view").$type<DemoView>().notNull().default("buyer"),
    /** Demo: changes made this demo day (DM-08). */
    demoChanges: integer("demo_changes").notNull().default(0),
    sheetsId: text("sheets_id"),
    lastActiveAt: integer("last_active_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("tenants_owner_uq").on(t.ownerTgId), index("tenants_last_active_idx").on(t.lastActiveAt)],
);

export const users = sqliteTable("users", {
  tgId: integer("tg_id").primaryKey(),
  lang: text("lang").$type<"uk" | "en">().notNull(),
  firstName: text("first_name").notNull(),
  username: text("username"),
  botBlocked: bool("bot_blocked").notNull().default(false),
  /** The three «what this shop can do» screens were seen or skipped (F-B1). */
  onboarded: bool("onboarded").notNull().default(false),
  createdAt: integer("created_at").notNull(),
  lastSeenAt: integer("last_seen_at").notNull(),
});

export const memberships = sqliteTable(
  "memberships",
  {
    tenantId: tenantId(),
    tgId: integer("tg_id")
      .notNull()
      .references(() => users.tgId),
    role: text("role").$type<Role>().notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.tgId] })],
);

export const invites = sqliteTable("invites", {
  token: text("token").primaryKey(),
  tenantId: tenantId(),
  role: text("role").$type<Role>().notNull(),
  createdBy: integer("created_by").notNull(),
  expiresAt: integer("expires_at").notNull(),
  usedBy: integer("used_by"),
  usedAt: integer("used_at"),
});

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    tgId: integer("tg_id")
      .notNull()
      .references(() => users.tgId),
    name: text("name").notNull(),
    phone: text("phone"),
    /** JSON, deliverySchema: prefills the next checkout. */
    lastDelivery: text("last_delivery"),
    newsOptIn: bool("news_opt_in").notNull().default(false),
    cartRemindOptIn: bool("cart_remind_opt_in").notNull().default(false),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [uniqueIndex("customers_tenant_tg_uq").on(t.tenantId, t.tgId)],
);

export const scheduledJobs = sqliteTable(
  "scheduled_jobs",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
    runAt: integer("run_at").notNull(),
    status: text("status").$type<"pending" | "done" | "failed">().notNull(),
    attempts: integer("attempts").notNull().default(0),
    payload: text("payload"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("scheduled_jobs_status_run_idx").on(t.status, t.runAt), uniqueIndex("scheduled_jobs_kind_ref_uq").on(t.kind, t.refId)],
);

/** Demo: the admin's changes to synthetic orders. */
export const demoOverrides = sqliteTable(
  "demo_overrides",
  {
    tenantId: tenantId(),
    refId: text("ref_id").notNull(),
    data: text("data").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.refId] })],
);

/** Counters of the whole deployment for the developer's report. */
export const dailyStats = sqliteTable(
  "daily_stats",
  {
    day: text("day").notNull(),
    key: text("key").notNull(),
    value: integer("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.key] })],
);

// ── Catalog (demo: in the preset until its section is changed) ───────────────

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    nameUk: text("name_uk").notNull(),
    nameEn: text("name_en").notNull(),
    /** lucide icon name. */
    icon: text("icon").notNull(),
    /** Photo backdrop token: "c1" → --pad-c1 (05-design §2.1). */
    tint: text("tint").notNull(),
    sort: integer("sort").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index("categories_tenant_sort_idx").on(t.tenantId, t.sort)],
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    categoryId: text("category_id").notNull(),
    nameUk: text("name_uk").notNull(),
    nameEn: text("name_en").notNull(),
    shortUk: text("short_uk").notNull(),
    shortEn: text("short_en").notNull(),
    descUk: text("desc_uk").notNull(),
    descEn: text("desc_en").notNull(),
    usageUk: text("usage_uk").notNull(),
    usageEn: text("usage_en").notNull(),
    /** JSON, ingredientSchema[]. */
    ingredients: text("ingredients").notNull(),
    cautionsUk: text("cautions_uk").notNull(),
    cautionsEn: text("cautions_en").notNull(),
    /** Bit masks of SKIN_TYPES, CONCERNS, BADGES. */
    skinTypes: integer("skin_types").notNull(),
    concerns: integer("concerns").notNull(),
    badges: integer("badges").notNull(),
    visible: bool("visible").notNull(),
    popularity: integer("popularity").notNull(),
    sort: integer("sort").notNull(),
    /** shop/search.ts searchText(). */
    searchText: text("search_text").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.id] }),
    index("products_category_idx").on(t.tenantId, t.categoryId, t.visible),
    index("products_popularity_idx").on(t.tenantId, t.popularity),
  ],
);

export const productImages = sqliteTable(
  "product_images",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    productId: text("product_id").notNull(),
    sort: integer("sort").notNull(),
    /** "/media/rosynka/p_barrier-hero" (static, see staticImage), "tg:<media.id>" or "r2:<key>". */
    src: text("src").notNull(),
    w: integer("w").notNull(),
    h: integer("h").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index("product_images_product_idx").on(t.tenantId, t.productId, t.sort)],
);

export const variants = sqliteTable(
  "variants",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    productId: text("product_id").notNull(),
    labelUk: text("label_uk").notNull(),
    labelEn: text("label_en").notNull(),
    amount: integer("amount").notNull(),
    unit: text("unit").$type<Unit>().notNull(),
    price: integer("price").notNull(),
    oldPrice: integer("old_price"),
    stock: integer("stock").notNull(),
    reserved: integer("reserved").notNull().default(0),
    sku: text("sku"),
    sort: integer("sort").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.id] }),
    index("variants_product_idx").on(t.tenantId, t.productId, t.sort),
    stockCheck("variants_stock_ck", t),
  ],
);

/** Photos uploaded in the admin part: which files of the private Telegram channel they are (06-architecture §9). */
export const media = sqliteTable(
  "media",
  {
    /** Its photo is stored elsewhere as "tg:<id>". */
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    /** JSON: { "1600": file_id, "800": …, "400": …, "160": … }. */
    files: text("files").notNull(),
    type: text("type").notNull(),
    w: integer("w").notNull(),
    h: integer("h").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("media_tenant_idx").on(t.tenantId, t.createdAt)],
);

/** Demo: stock of the variants that changed, while the products live in the preset. */
export const stockOverrides = sqliteTable(
  "stock_overrides",
  {
    tenantId: tenantId(),
    variantId: text("variant_id").notNull(),
    stock: integer("stock").notNull(),
    reserved: integer("reserved").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.variantId] }), stockCheck("stock_overrides_stock_ck", t)],
);

export const banners = sqliteTable(
  "banners",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    image: text("image").notNull(),
    titleUk: text("title_uk").notNull(),
    titleEn: text("title_en").notNull(),
    /** Mini App route: "/catalog/c_sets", "/ai", "/product/p_barrier". */
    link: text("link").notNull(),
    sort: integer("sort").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index("banners_tenant_sort_idx").on(t.tenantId, t.sort)],
);

export const promoCodes = sqliteTable(
  "promo_codes",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    /** Upper case (shop/promo.ts normalizeCode). */
    code: text("code").notNull(),
    type: text("type").$type<PromoType>().notNull(),
    /** Percent (1–90) or kopiyky. */
    value: integer("value").notNull(),
    minTotal: integer("min_total"),
    categoryId: text("category_id"),
    /** The last moment the code works. */
    validUntil: integer("valid_until"),
    maxUses: integer("max_uses"),
    oncePerCustomer: bool("once_per_customer").notNull(),
    active: bool("active").notNull(),
    usedCount: integer("used_count").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), uniqueIndex("promo_codes_code_uq").on(t.tenantId, t.code)],
);

export const kbArticles = sqliteTable(
  "kb_articles",
  {
    id: text("id").notNull(),
    tenantId: tenantId(),
    section: text("section").$type<KbSection>().notNull(),
    titleUk: text("title_uk").notNull(),
    titleEn: text("title_en").notNull(),
    bodyUk: text("body_uk").notNull(),
    bodyEn: text("body_en").notNull(),
    visible: bool("visible").notNull(),
    updatedAt: integer("updated_at").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.id] }), index("kb_articles_section_idx").on(t.tenantId, t.section)],
);

// ── Buying ───────────────────────────────────────────────────────────────────

const customerId = () =>
  text("customer_id")
    .notNull()
    .references(() => customers.id);

export const favorites = sqliteTable(
  "favorites",
  {
    tenantId: tenantId(),
    customerId: customerId(),
    productId: text("product_id").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.customerId, t.productId] })],
);

export const carts = sqliteTable(
  "carts",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    customerId: customerId(),
    promoCode: text("promo_code"),
    updatedAt: integer("updated_at").notNull(),
    remindedAt: integer("reminded_at"),
  },
  (t) => [uniqueIndex("carts_customer_uq").on(t.customerId), index("carts_updated_idx").on(t.updatedAt)],
);

export const cartItems = sqliteTable(
  "cart_items",
  {
    tenantId: tenantId(),
    cartId: text("cart_id").notNull(),
    variantId: text("variant_id").notNull(),
    qty: integer("qty").notNull(),
    addedAt: integer("added_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.variantId] })],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    /** «№ 1042»: counts up within the shop. */
    no: integer("no").notNull(),
    customerId: customerId(),
    status: text("status").$type<OrderStatus>().notNull(),
    paymentMethod: text("payment_method").$type<PaymentMethod>().notNull(),
    itemsTotal: integer("items_total").notNull(),
    discount: integer("discount").notNull(),
    /** null = Nova Poshta's rates, paid to the carrier. */
    deliveryCost: integer("delivery_cost"),
    total: integer("total").notNull(),
    promoCode: text("promo_code"),
    contactName: text("contact_name").notNull(),
    phone: text("phone").notNull(),
    /** JSON, deliverySchema. */
    delivery: text("delivery").notNull(),
    comment: text("comment"),
    ttn: text("ttn"),
    cancelReason: text("cancel_reason"),
    holdUntil: integer("hold_until"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [
    index("orders_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
    index("orders_customer_idx").on(t.customerId, t.createdAt),
    uniqueIndex("orders_tenant_no_uq").on(t.tenantId, t.no),
    index("orders_hold_idx").on(t.status, t.holdUntil),
  ],
);

const orderId = () =>
  text("order_id")
    .notNull()
    .references(() => orders.id);

/** Names, price and photo as they were when the order was made. */
export const orderItems = sqliteTable(
  "order_items",
  {
    tenantId: tenantId(),
    orderId: orderId(),
    variantId: text("variant_id").notNull(),
    productId: text("product_id").notNull(),
    nameUk: text("name_uk").notNull(),
    nameEn: text("name_en").notNull(),
    labelUk: text("label_uk").notNull(),
    labelEn: text("label_en").notNull(),
    price: integer("price").notNull(),
    qty: integer("qty").notNull(),
    image: text("image"),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.variantId] })],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    orderId: orderId(),
    status: text("status").$type<OrderStatus>().notNull(),
    /** null = the system (payment, timeout). */
    byTgId: integer("by_tg_id"),
    note: text("note"),
    at: integer("at").notNull(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.at)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    orderId: orderId(),
    provider: text("provider").notNull(),
    invoiceId: text("invoice_id"),
    status: text("status").$type<PaymentStatus>().notNull(),
    amount: integer("amount").notNull(),
    pageUrl: text("page_url"),
    /** shared PaymentFailure. */
    failureReason: text("failure_reason").$type<PaymentFailure>(),
    /** When the provider changed the status we know; older news is dropped. */
    providerModifiedAt: integer("provider_modified_at"),
    /** When we last asked the provider ourselves. */
    checkedAt: integer("checked_at"),
    /** Kopiyky that have gone back. */
    refunded: integer("refunded").notNull().default(0),
    /** rf_<payment>_<n>: every request to the provider has its own. */
    refundExtRef: text("refund_ext_ref"),
    refundStatus: text("refund_status").$type<"requested" | "processing" | "done" | "failed">(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("payments_invoice_uq").on(t.provider, t.invoiceId), index("payments_status_updated_idx").on(t.status, t.updatedAt),
    index("payments_order_idx").on(t.orderId),
    // Only refunds on their way: the cron looks for them every minute.
    index("payments_refund_open_idx").on(t.refundStatus).where(sql`refund_status in ('requested', 'processing')`),
  ],
);

/** Webhook idempotency (08-payments §7). */
export const paymentEvents = sqliteTable(
  "payment_events",
  {
    provider: text("provider").notNull(),
    invoiceId: text("invoice_id").notNull(),
    modifiedAt: integer("modified_at").notNull(),
    status: text("status").notNull(),
    receivedAt: integer("received_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.invoiceId, t.modifiedAt, t.status] })],
);

export const promoUses = sqliteTable(
  "promo_uses",
  {
    tenantId: tenantId(),
    promoId: text("promo_id").notNull(),
    customerId: customerId(),
    orderId: orderId(),
    at: integer("at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.promoId, t.orderId] }), index("promo_uses_customer_idx").on(t.promoId, t.customerId)],
);

// ── Mia and messages ─────────────────────────────────────────────────────────

export const aiDialogs = sqliteTable(
  "ai_dialogs",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    customerId: customerId(),
    status: text("status").$type<DialogStatus>().notNull(),
    /** JSON: the product or order the chat was opened from. */
    context: text("context"),
    unknownCount: integer("unknown_count").notNull().default(0),
    handoverAt: integer("handover_at"),
    managerTgId: integer("manager_tg_id"),
    lastAt: integer("last_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("ai_dialogs_status_idx").on(t.tenantId, t.status, t.lastAt), uniqueIndex("ai_dialogs_customer_uq").on(t.customerId)],
);

export const aiMessages = sqliteTable(
  "ai_messages",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    dialogId: text("dialog_id").notNull(),
    role: text("role").$type<"user" | "assistant" | "manager" | "system">().notNull(),
    text: text("text").notNull(),
    /** JSON array of product ids. */
    productIds: text("product_ids"),
    channel: text("channel").$type<"app" | "bot">().notNull(),
    tgMessageId: integer("tg_message_id"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("ai_messages_dialog_idx").on(t.dialogId, t.createdAt)],
);

/** A manager's reply in Telegram finds its dialog by the message it answers. */
export const aiHandoverMsgs = sqliteTable(
  "ai_handover_msgs",
  {
    tenantId: tenantId(),
    managerTgId: integer("manager_tg_id").notNull(),
    tgMessageId: integer("tg_message_id").notNull(),
    dialogId: text("dialog_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.managerTgId, t.tgMessageId] })],
);

export const aiUnknown = sqliteTable(
  "ai_unknown",
  {
    tenantId: tenantId(),
    questionKey: text("question_key").notNull(),
    sample: text("sample").notNull(),
    count: integer("count").notNull(),
    lastAt: integer("last_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.questionKey] })],
);

export const aiCache = sqliteTable(
  "ai_cache",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    lang: text("lang").$type<"uk" | "en">().notNull(),
    catalogVersion: text("catalog_version").notNull(),
    answer: text("answer").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.scope, t.key, t.lang] })],
);

export const aiUsage = sqliteTable(
  "ai_usage",
  {
    tenantId: tenantId(),
    day: text("day").notNull(),
    /** "*" = the whole shop. */
    customerId: text("customer_id").notNull(),
    count: integer("count").notNull(),
    tokens: integer("tokens").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tenantId, t.day, t.customerId] })],
);

export const broadcasts = sqliteTable(
  "broadcasts",
  {
    id: text("id").primaryKey(),
    tenantId: tenantId(),
    audience: text("audience").$type<Audience>().notNull(),
    textUk: text("text_uk").notNull(),
    textEn: text("text_en").notNull(),
    image: text("image"),
    button: text("button"),
    status: text("status").$type<"sending" | "done">().notNull(),
    total: integer("total").notNull(),
    sent: integer("sent").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    cursor: text("cursor"),
    createdBy: integer("created_by").notNull(),
    createdAt: integer("created_at").notNull(),
    finishedAt: integer("finished_at"),
  },
  (t) => [index("broadcasts_tenant_idx").on(t.tenantId, t.createdAt)],
);

/** What the bot waits for in a chat. */
export const botState = sqliteTable("bot_state", {
  tgId: integer("tg_id").primaryKey(),
  awaiting: text("awaiting").notNull(),
  refId: text("ref_id"),
  expiresAt: integer("expires_at").notNull(),
});

export type Tenant = typeof tenants.$inferSelect;
export type User = typeof users.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Cart = typeof carts.$inferSelect;
export type CartItem = typeof cartItems.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type AiDialog = typeof aiDialogs.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type ScheduledJob = typeof scheduledJobs.$inferSelect;
