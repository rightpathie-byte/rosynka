// DataSource (06-architecture §5): the rest of the code reads the shop through it and does not know whether it runs
// in production or in the demo.
// - ProductionSource: D1 only.
// - DemoSource: each section comes from the preset until it is changed, then from D1; stock = preset + overrides.
//   Stage 11 adds the synthetic orders and chats — here, behind the same methods.
import { inMask, SHOP_SECTIONS, type ShopSection } from "../../shared/constants";
import type { Db } from "../db/client";
import { readCatalog, readProduct, readStock } from "../db/repos/catalog";
import { promoUseCounts, readBanners, readKb, readPromos } from "../db/repos/content";
import { listDialogs } from "../db/repos/dialogs";
import { listOrders, statsRows } from "../db/repos/orders";
import { readOverrides } from "../db/repos/stock";
import type { Tenant } from "../db/schema";
import { getPreset, type Preset } from "../presets";
import type { AdminDialog, Banner, Catalog, DialogFilter, KbArticle, OrderFilter, OrderPage, Product, PromoCode, StatsInputs, StockLevel, TimeRange } from "./types";

/** The part of a tenant the data depends on. */
export type Shop = Pick<Tenant, "id" | "mode" | "preset" | "materialized">;

export interface DataSource {
  /**
   * Categories and all products, hidden ones too, with their stock now; without the long texts.
   * `variantIds`: only the products of these variants (a cart does not need the rest).
   */
  catalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog>;
  product(shop: Shop, productId: string): Promise<Product | null>;
  /** By variant id; a variant that does not exist is missing from the map. */
  stock(shop: Shop, variantIds: readonly string[]): Promise<Map<string, StockLevel>>;
  kb(shop: Shop): Promise<KbArticle[]>;
  promos(shop: Shop): Promise<PromoCode[]>;
  banners(shop: Shop): Promise<Banner[]>;
  ordersForAdmin(shop: Shop, filter: OrderFilter): Promise<OrderPage>;
  statsInputs(shop: Shop, range: TimeRange): Promise<StatsInputs>;
  dialogsForAdmin(shop: Shop, filter: DialogFilter): Promise<AdminDialog[]>;
}

export class ProductionSource implements DataSource {
  constructor(protected readonly db: Db) {}

  catalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog> {
    return readCatalog(this.db, shop.id, variantIds);
  }
  product(shop: Shop, productId: string): Promise<Product | null> {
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

  override async catalog(shop: Shop, variantIds?: readonly string[]): Promise<Catalog> {
    if (!inPreset(shop, "products")) return super.catalog(shop, variantIds);
    const { categories, products: all } = this.preset(shop);
    const wanted = variantIds && new Set(variantIds);
    const products = wanted ? all.filter((p) => p.variants.some((v) => wanted.has(v.id))) : all;
    const changed = await readOverrides(this.db, shop.id, variantIds);
    return {
      categories,
      products: products.map(({ descUk: _1, descEn: _2, usageUk: _3, usageEn: _4, ingredients: _5, cautionsUk: _6, cautionsEn: _7, ...p }) => withStock(p, changed)),
    };
  }

  override async product(shop: Shop, productId: string): Promise<Product | null> {
    if (!inPreset(shop, "products")) return super.product(shop, productId);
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
}

export function dataSourceFor(db: Db, shop: Pick<Shop, "mode">, now: number, tz: string): DataSource {
  return shop.mode === "demo" ? new DemoSource(db, now, tz) : new ProductionSource(db);
}
