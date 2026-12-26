import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { SHOP_SECTIONS } from "../shared/constants";
import { parseSettings } from "../shared/types";
import { demoDayOf } from "../src/core/demo/day";
import { createShop } from "../src/data/newShop";
import { dataSourceFor } from "../src/data/source";
import { enterShop } from "../src/data/tenant";
import { rawBatch } from "../src/db/batch";
import { setCartItem } from "../src/db/repos/carts";
import { ensureCustomer } from "../src/db/repos/customers";
import { countDemoChanges } from "../src/db/repos/demo";
import { copySections } from "../src/db/repos/sections";
import { createTestDb } from "./helpers/d1";
import { testEnv } from "./helpers/env";
import { buy, NOW, preset, productionShop, TZ, visit } from "./helpers/shop";

const HOUR = 3_600_000;
const CATALOG_TABLES = ["categories", "products", "product_images", "variants", "promo_codes", "banners", "kb_articles", "stock_overrides"];

describe("demo", () => {
  it("DM-01: the first visit writes ≤ 8 rows; the catalog is read from the preset", async () => {
    const t = createTestDb();
    const v = await visit(t.db, 1);
    expect(t.written).toEqual({ total: 7, byTable: { tenants: 4, users: 1, memberships: 2 } });

    const source = dataSourceFor(t.db, v.tenant, NOW, TZ);
    const catalog = await source.catalog(v.tenant);
    expect([catalog.categories.length, catalog.products.length]).toEqual([6, 29]);
    expect(catalog.products[0]).not.toHaveProperty("descUk");
    expect(await source.product(v.tenant, "p_barrier")).toEqual(preset().products.find((p) => p.id === "p_barrier"));
    expect(await source.product(v.tenant, "p_nope")).toBeNull();
    expect([(await source.promos(v.tenant)).length, (await source.banners(v.tenant)).length]).toEqual([4, 3]);
    expect([(await source.kb(v.tenant)).length, (await source.dialogsForAdmin(v.tenant, {})).length]).toEqual([12, 3]);
    for (const table of CATALOG_TABLES) expect(t.sqlite.prepare(`select * from ${table}`).all(), table).toEqual([]);

    // The second visit, and three parallel requests of a new visitor.
    expect((await visit(t.db, 1, NOW + 1000)).tenant.id).toBe(v.tenant.id);
    expect(t.written.total).toBe(7);
    const same = await Promise.all([visit(t.db, 2), visit(t.db, 2), visit(t.db, 2)]);
    expect(new Set(same.map((x) => x.tenant.id)).size).toBe(1);
    expect(t.written.total).toBe(14);
  });

  it("written rows are those a local D1 reported (meta.rows_written, stage 2)", async () => {
    const t = createTestDb();
    const v = await visit(t.db, 1);
    const rows = async (f: () => Promise<unknown>) => {
      t.resetWritten();
      await f();
      return t.written.total;
    };
    const c = await ensureCustomer(t.db, v.tenant.id, v.user, NOW);
    expect(await rows(() => setCartItem(t.db, v.tenant.id, c.id, "v_calm_150", 2, NOW))).toBe(6);
    expect(await rows(() => buy(t.db, v, "v_vitaminc_30", 2))).toBe(14);
    expect(await rows(() => copySections(t.db, v.tenant.id, preset(), ["products"]))).toBe(431); // 422 then; three photos of sets were added in stage 12
  });

  it("the visitor owns the sandbox and sees what the chosen role sees", async () => {
    const { db } = createTestDb();
    const { tenant, role } = await visit(db, 1);
    expect(role).toBeNull();
    for (const view of ["manager", "owner", "buyer"] as const) {
      await rawBatch(db, [sql`update tenants set demo_view = ${view} where id = ${tenant.id}`]);
      expect((await visit(db, 1)).role).toBe(view === "buyer" ? null : view);
    }
  });

  it("DM-07: the day's limit of new sandboxes → DEMO_FULL, known visitors still enter", async () => {
    const t = createTestDb();
    await visit(t.db, 1, NOW, 2);
    await visit(t.db, 2, NOW, 2);
    await expect(visit(t.db, 3, NOW, 2)).rejects.toMatchObject({ code: "DEMO_FULL" });
    expect((await visit(t.db, 1, NOW + HOUR, 2)).user.tgId).toBe(1);
    // An old sandbox that is active today does not count: the next UTC day starts from zero.
    await visit(t.db, 1, NOW + 13 * HOUR, 2);
    expect((await visit(t.db, 3, NOW + 13 * HOUR, 2)).user.tgId).toBe(3);
  });

  it("the visitor's changes are counted up to a limit", async () => {
    const t = createTestDb();
    const { tenant } = await visit(t.db, 1);
    expect(await countDemoChanges(t.db, tenant.id, 10, 15)).toBe(true);
    expect(await countDemoChanges(t.db, tenant.id, 10, 15)).toBe(false);
    expect(await countDemoChanges(t.db, tenant.id, 5, 15)).toBe(true);
  });

  it("only the copied section moves to D1, the rest stays in the preset", async () => {
    const t = createTestDb();
    const v = await visit(t.db, 1);
    await copySections(t.db, v.tenant.id, preset(), ["banners"]);
    t.sqlite.exec("update banners set title_uk = 'Нове' where id = 'b_mia'");
    const shop = (await visit(t.db, 1)).tenant;
    const source = dataSourceFor(t.db, shop, NOW, TZ);
    expect((await source.banners(shop)).map((b) => b.titleUk)[1]).toBe("Нове");
    expect(t.sqlite.prepare("select * from products").all()).toEqual([]);
    expect((await source.catalog(shop)).products).toHaveLength(29);
  });

  it("the demo day starts at 04:00 in Kyiv", () => {
    expect(demoDayOf(Date.UTC(2026, 11, 19, 1, 59), TZ)).toBe("2026-12-18");
    expect(demoDayOf(Date.UTC(2026, 11, 19, 2, 0), TZ)).toBe("2026-12-19");
    expect(demoDayOf(Date.UTC(2026, 6, 19, 1, 0), TZ)).toBe("2026-07-19");
  });
});

describe("production", () => {
  const env = testEnv({ MODE: "production", INITIAL_OWNER_IDS: "77" });
  const enter = (db: Parameters<typeof enterShop>[0], tgId: number) => enterShop(db, env, { tgId, firstName: "Olena", username: "olena", lang: "en" }, NOW);

  it("everybody enters the one shop; without it there is nothing to enter", async () => {
    const t = createTestDb();
    await expect(enter(t.db, 5)).rejects.toThrow("init-shop");
    const shop = await productionShop(t.db, [1, 2, 2]);
    const roles = [];
    for (const id of [1, 5, 77]) {
      const v = await enter(t.db, id);
      expect(v.tenant.id).toBe(shop.id);
      roles.push(v.role);
    }
    expect(roles).toEqual(["owner", null, "owner"]);
    // The owner's made-up name gives way to the one in Telegram, their language stays.
    expect((await enter(t.db, 1)).user).toMatchObject({ firstName: "Olena", lang: "uk" });
  });

  it("init-shop: the whole preset in D1, without the demo's address; a second run changes nothing", async () => {
    const t = createTestDb();
    const shop = await productionShop(t.db);
    expect(shop.materialized).toBe(2 ** SHOP_SECTIONS.length - 1);
    expect(parseSettings(shop.settings)).toMatchObject({ pickup: null, aiDailyLimit: 30 });
    const source = dataSourceFor(t.db, shop, NOW, TZ);
    const p = preset();
    const { categories, products } = await source.catalog(shop);
    expect(categories).toEqual(p.categories);
    expect(products.map((x) => [x.id, x.visible, x.searchText, x.images, x.variants])).toEqual(p.products.map((x) => [x.id, x.visible, x.searchText, x.images, x.variants]));
    for (const x of p.products) expect(await source.product(shop, x.id)).toEqual(x);
    expect(new Set(await source.promos(shop))).toEqual(new Set(p.promos));
    expect(await source.banners(shop)).toEqual(p.banners);

    t.resetWritten();
    expect(await createShop(t.db, { preset: "cosmetics", name: "Other", owners: [9], lang: "uk" }, NOW, TZ)).toMatchObject({ created: false, tenant: { name: "Shop" } });
    expect(t.written.total).toBe(0);
  });
});
