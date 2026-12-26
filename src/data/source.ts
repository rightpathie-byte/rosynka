// DataSource (06-architecture §5): the rest of the code reads the shop through it and does not know whether it runs
// in production or in the demo.
// - ProductionSource: D1 only.
// - DemoSource: each section comes from the preset until it is changed, then from D1; stock = preset + overrides.
//   Orders and chats of made-up buyers are added to the visitor's own ones.
import { inMask, SHOP_SECTIONS, type OrderStatus, type ShopSection } from "../../shared/constants";
import type { Db } from "../db/client";
import { readCatalog, readProduct, readStock } from "../db/repos/catalog";
import { promoUseCounts, readBanners, readKb, readPromos } from "../db/repos/content";
import { listDialogs } from "../db/repos/dialogs";
import { countByStatus, cursorOf, getOrder, listOrders, ORDERS_PAGE, statsRows } from "../db/repos/orders";
import { readDemoOverrides } from "../db/repos/demo";
import { readOverrides } from "../db/repos/stock";
import { demoDayOf, demoDayStart } from "../core/demo/day";
import { demoDialogs } from "../shop/demo/dialogs";
import { generateDemoOrders, isSynthetic } from "../shop/demo/synthetic";
import { withOverride, type OrderOverride } from "./demoOrders";
import type { Tenant } from "../db/schema";
import { getPreset, type Preset } from "../presets";
import type { AdminDialog, AdminOrder, Banner, Catalog, DialogFilter, KbArticle, OrderFilter, OrderPage, Product, PromoCode, StatsInputs, StockLevel, TimeRange } from "./types";

/** The part of a tenant the data depends on. */
export type Shop = Pick<Tenant, "id" | "mode" | "preset" | "materialized" | "seed">;

export interface DataSource {
  /**
   * Categories and all products, hidden ones too, with their stock now; without the long texts.
   * `variantIds`: only the products of these variants (a cart does not need the rest).
   */
  catalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog>;
  product(shop: Shop, productId: string): Promise<Product | null>;
  /** The same two as the owner typed them: an English text that is not there yet is empty. Everybody else gets the Ukrainian one. */
  rawCatalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog>;
  rawProduct(shop: Shop, productId: string): Promise<Product | null>;
  /** By variant id; a variant that does not exist is missing from the map. */
  stock(shop: Shop, variantIds: readonly string[]): Promise<Map<string, StockLevel>>;
  kb(shop: Shop): Promise<KbArticle[]>;
  promos(shop: Shop): Promise<PromoCode[]>;
  banners(shop: Shop): Promise<Banner[]>;
  ordersForAdmin(shop: Shop, filter: OrderFilter): Promise<OrderPage>;
  orderForAdmin(shop: Shop, orderId: string): Promise<AdminOrder | null>;
  orderCounts(shop: Shop): Promise<Partial<Record<OrderStatus, number>>>;
  statsInputs(shop: Shop, range: TimeRange): Promise<StatsInputs>;
  dialogsForAdmin(shop: Shop, filter: DialogFilter): Promise<AdminDialog[]>;
}

const EN_FIELDS = ["name", "short", "desc", "usage", "cautions"] as const;

/** «Немає перекладу» is the owner's business: a buyer reads the Ukrainian text instead of nothing. */
function inEnglish<T extends object>(row: T): T {
  const texts = row as Record<string, unknown>;
  const missing = EN_FIELDS.filter((f) => texts[`${f}En`] === "" && texts[`${f}Uk`]);
  return missing.length === 0 ? row : { ...row, ...Object.fromEntries(missing.map((f) => [`${f}En`, texts[`${f}Uk`]])) };
}

export class ProductionSource implements DataSource {
  constructor(protected readonly db: Db) {}

  async catalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog> {
    const { categories, products } = await this.rawCatalog(shop, variantIds);
    return { categories: categories.map(inEnglish), products: products.map(inEnglish) };
  }
  async product(shop: Shop, productId: string): Promise<Product | null> {
    const p = await this.rawProduct(shop, productId);
    return p && { ...inEnglish(p), ingredients: p.ingredients.map((i) => (i.name_en && (i.role_en || !i.role_uk) ? i : { ...i, name_en: i.name_en || i.name, role_en: i.role_en || i.role_uk })) };
  }
  rawCatalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog> {
    return readCatalog(this.db, shop.id, variantIds);
  }
  rawProduct(shop: Shop, productId: string): Promise<Product | null> {
    return readProduct(this.db, shop.id, productId);
  }
  stock(shop: Shop, variantIds: readonly string[]): Promise<Map<string, StockLevel>> {
    return readStock(this.db, shop.id, variantIds);
  }
  kb(shop: Shop): Promise<KbArticle[]> {
    return readKb(this.db, shop.id);
  }
  promos(shop: Shop): Promise<PromoCode[]> {
    return readPromos(this.db, shop.id);
  }
  banners(shop: Shop): Promise<Banner[]> {
    return readBanners(this.db, shop.id);
  }
  ordersForAdmin(shop: Shop, filter: OrderFilter): Promise<OrderPage> {
    return listOrders(this.db, shop.id, filter);
  }
  orderForAdmin(shop: Shop, orderId: string): Promise<AdminOrder | null> {
    return getOrder(this.db, shop.id, orderId);
  }
  orderCounts(shop: Shop): Promise<Partial<Record<OrderStatus, number>>> {
    return countByStatus(this.db, shop.id);
  }
  statsInputs(shop: Shop, range: TimeRange): Promise<StatsInputs> {
    return statsRows(this.db, shop.id, range);
  }
  dialogsForAdmin(shop: Shop, filter: DialogFilter): Promise<AdminDialog[]> {
    return listDialogs(this.db, shop.id, filter);
  }
}

/** Is the section still read from the preset's code? */
export function inPreset(shop: Pick<Shop, "mode" | "materialized">, section: ShopSection): boolean {
  return shop.mode === "demo" && !inMask(SHOP_SECTIONS, shop.materialized, section);
}

/** The preset's stock numbers of these variants (all of them by default). */
export function presetStock(preset: Preset, variantIds?: readonly string[]): Map<string, StockLevel> {
  const wanted = variantIds && new Set(variantIds);
  return new Map(
    preset.products.flatMap((p) => p.variants.filter((v) => !wanted || wanted.has(v.id)).map((v) => [v.id, { stock: v.stock, reserved: v.reserved }] as const)),
  );
}

/** The preset is shared by all sandboxes of an isolate, so a product with another stock is a copy. */
function withStock<T extends Pick<Product, "variants">>(p: T, changed: ReadonlyMap<string, StockLevel>): T {
  return p.variants.some((v) => changed.has(v.id)) ? { ...p, variants: p.variants.map((v) => ({ ...v, ...changed.get(v.id) })) } : p;
}

export class DemoSource extends ProductionSource {
  constructor(
    db: Db,
    private readonly now: number,
    private readonly tz: string,
  ) {
    super(db);
  }

  private preset(shop: Shop): Preset {
    return getPreset(shop.preset, this.now, this.tz);
  }

  override async rawCatalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog> {
    if (!inPreset(shop, "products")) return super.rawCatalog(shop, variantIds);
    const { categories, products: all } = this.preset(shop);
    const wanted = variantIds && new Set(variantIds);
    const products = wanted ? all.filter((p) => p.variants.some((v) => wanted.has(v.id))) : all;
    const changed = await readOverrides(this.db, shop.id, variantIds);
    return {
      categories,
      products: products.map(({ descUk: _1, descEn: _2, usageUk: _3, usageEn: _4, ingredients: _5, cautionsUk: _6, cautionsEn: _7, ...p }) => withStock(p, changed)),
    };
  }

  override async rawProduct(shop: Shop, productId: string): Promise<Product | null> {
    if (!inPreset(shop, "products")) return super.rawProduct(shop, productId);
    const found = this.preset(shop).products.find((p) => p.id === productId);
    return found ? withStock(found, await readOverrides(this.db, shop.id, found.variants.map((v) => v.id))) : null;
  }

  override async stock(shop: Shop, variantIds: readonly string[]): Promise<Map<string, StockLevel>> {
    if (!inPreset(shop, "products")) return super.stock(shop, variantIds);
    return new Map([...presetStock(this.preset(shop), variantIds), ...(await readOverrides(this.db, shop.id, variantIds))]);
  }

  override async kb(shop: Shop): Promise<KbArticle[]> {
    return inPreset(shop, "kb") ? this.preset(shop).kb : super.kb(shop);
  }

  override async promos(shop: Shop): Promise<PromoCode[]> {
    if (!inPreset(shop, "promos")) return super.promos(shop);
    const { promos } = this.preset(shop);
    const used = await promoUseCounts(this.db, shop.id, promos.map((p) => p.id));
    return promos.map((p) => ({ ...p, usedCount: used.get(p.id) ?? 0 }));
  }

  override async banners(shop: Shop): Promise<Banner[]> {
    return inPreset(shop, "banners") ? this.preset(shop).banners : super.banners(shop);
  }

  /** Made once per request; the visitor's changes are laid over them. */
  private made: Promise<AdminOrder[]> | null = null;
  private synthetic(shop: Shop): Promise<AdminOrder[]> {
    return (this.made ??= readDemoOverrides<OrderOverride>(this.db, shop.id).then((changed) =>
      generateDemoOrders(this.preset(shop), shop.id, shop.seed, demoDayOf(this.now, this.tz), this.tz).map((o) => withOverride(o, changed.get(o.id))),
    ));
  }

  override async ordersForAdmin(shop: Shop, filter: OrderFilter): Promise<OrderPage> {
    const limit = filter.limit ?? ORDERS_PAGE;
    const [own, made] = await Promise.all([super.ordersForAdmin(shop, { ...filter, limit }), this.synthetic(shop)]);
    const { at, id } = cursorOf(filter.cursor);
    const statuses = filter.status && [filter.status].flat();
    const q = filter.q?.trim().toLowerCase();
    const more = made.filter(
      (o) =>
        (!statuses || statuses.includes(o.status)) &&
        (!q || o.contactName.toLowerCase().includes(q) || (/^[\s#№]*\d+$/.test(q) && o.no === Number(q.replace(/\D/g, "")))) &&
        (at === null || o.createdAt < at || (o.createdAt === at && o.id < id)),
    );
    const all = [...own.orders, ...more].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
    const orders = all.slice(0, limit);
    const last = orders.at(-1);
    return { orders, next: last && (all.length > limit || own.next !== null) ? `${last.createdAt}_${last.id}` : null };
  }

  override async orderForAdmin(shop: Shop, orderId: string): Promise<AdminOrder | null> {
    return isSynthetic(orderId) ? ((await this.synthetic(shop)).find((o) => o.id === orderId) ?? null) : super.orderForAdmin(shop, orderId);
  }

  override async orderCounts(shop: Shop): Promise<Partial<Record<OrderStatus, number>>> {
    const [own, made] = await Promise.all([super.orderCounts(shop), this.synthetic(shop)]);
    const n = { ...own };
    for (const { status } of made) n[status] = (n[status] ?? 0) + 1;
    return n;
  }

  override async statsInputs(shop: Shop, range: TimeRange): Promise<StatsInputs> {
    const [own, made] = await Promise.all([super.statsInputs(shop, range), this.synthetic(shop)]);
    const inRange = (ms: number) => ms >= range.from && ms < range.to;
    const orders = made.filter((o) => inRange(o.createdAt)).reverse();
    const chats = demoDialogs(shop, demoDayStart(this.now, this.tz)).filter((d) => inRange(d.lastAt));
    return {
      orders: [...orders, ...own.orders],
      items: [...orders.flatMap((o) => o.items), ...own.items],
      dialogs: { total: own.dialogs.total + chats.length, handedOver: own.dialogs.handedOver + chats.filter((d) => d.handoverAt !== null).length },
    };
  }

  override async dialogsForAdmin(shop: Shop, filter: DialogFilter): Promise<AdminDialog[]> {
    const own = await super.dialogsForAdmin(shop, filter);
    if ((filter.tab ?? "all") !== "all") return own;
    const examples = demoDialogs(shop, demoDayStart(this.now, this.tz)).filter((d) => filter.since === undefined || d.lastAt >= filter.since);
    return [...own, ...examples].sort((a, b) => b.lastAt - a.lastAt).slice(0, filter.limit ?? 50);
  }
}

export function dataSourceFor(db: Db, shop: Pick<Shop, "mode">, now: number, tz: string): DataSource {
  return shop.mode === "demo" ? new DemoSource(db, now, tz) : new ProductionSource(db);
}
