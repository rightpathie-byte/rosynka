import { readdirSync, readFileSync } from "node:fs";
import { getTableColumns, is, sql } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { SECTION_ROLE, type AdminSection } from "../shared/constants";
import { canUse, effectiveRole, requireRole } from "../src/core/auth/roles";
import { rawBatch } from "../src/db/batch";
import type { Db } from "../src/db/client";
import * as carts from "../src/db/repos/carts";
import * as catalog from "../src/db/repos/catalog";
import * as content from "../src/db/repos/content";
import * as customers from "../src/db/repos/customers";
import * as favorites from "../src/db/repos/favorites";
import * as demo from "../src/db/repos/demo";
import * as dialogs from "../src/db/repos/dialogs";
import * as orders from "../src/db/repos/orders";
import * as sections from "../src/db/repos/sections";
import * as stock from "../src/db/repos/stock";
import * as tenants from "../src/db/repos/tenants";
import * as schema from "../src/db/schema";
import { createTestDb } from "./helpers/d1";
import { buy, NOW, preset, visit } from "./helpers/shop";

/** They find the shop of a request, or work with a person across shops. */
const WITHOUT_TENANT = ["enterDemo", "enterProduction", "findProductionTenant", "getUser", "insertUser", "refreshUser", "setUser", "stockFailure", "cursorOf", "cartChanged", "orderMoved", "paymentMoved",
  // The webhook and the cron work for all shops at once.
  "unpaidOrders", "findPaymentByInvoice", "rememberEvent", "forgetEvent", "staleInvoices", "openRefunds", "dueMessages", "messageData", "claimJob", "putBack",
  // The address of a picture has no shop in it (AC-10).
  "findMedia",
  // Cron: broadcasts of all shops.
  "dueBroadcast", "dueTimeouts",
  // The free allowance of the model and its ready answers are shared by all shops of the Worker.
  "spentIn", "readAnswer", "keepAnswer",
  // Cron: the spreadsheets, forgotten carts and the report cover all shops.
  "leaseSync", "finishSync", "retrySync", "reviveSync", "syncOrders", "forgottenCarts", "addErrors", "claimReport", "releaseReport", "dayTotals",
  // Cron: sandboxes to remove.
  "idleSandboxes"];
const GLOBAL_TABLES = ["ai_cache", "bot_state", "daily_stats", "payment_events", "tenants", "users"];

/** Two sandboxes with the same products, promo codes and kind of orders, but different words in them. */
async function twoShops(db: Db) {
  const make = async (tgId: number, mark: string) => {
    const v = await visit(db, tgId);
    const id = v.tenant.id;
    const customer = await customers.ensureCustomer(db, id, { tgId, firstName: mark }, NOW);
    const order = await buy(db, v, "v_calm_150", tgId, { contactName: mark, comment: mark });
    await carts.setCartItem(db, id, customer.id, "v_calm_150", tgId, NOW);
    await carts.setCartPromo(db, id, customer.id, mark, NOW);
    await favorites.addFavorite(db, id, customer.id, `p_${mark}`, NOW);
    await rawBatch(db, [sql`insert into promo_uses (tenant_id, promo_id, customer_id, order_id, at) values (${id}, 'promo_welcome10', ${customer.id}, ${order.id}, 1)`]);
    await sections.copySections(db, id, { ...preset(), kb: [{ id: "kb_1", section: "about", titleUk: mark, titleEn: mark, bodyUk: mark, bodyEn: mark, visible: true, updatedAt: 1, version: 1 }] }, ["products", "kb", "promos", "banners"]);
    const set = (table: string, column: string) => sql`update ${sql.raw(table)} set ${sql.raw(column)} = ${mark} where tenant_id = ${id}`;
    await rawBatch(db, [
      ...[["categories", "name_uk"], ["products", "name_uk"], ["products", "usage_uk"], ["product_images", "src"], ["variants", "label_uk"], ["promo_codes", "category_id"], ["banners", "title_uk"]].map(([t, c]) => set(t!, c!)),
      sql`insert into ai_dialogs (id, tenant_id, customer_id, status, unknown_count, last_at, created_at) values (${`d_${mark}`}, ${id}, ${customer.id}, 'human', 1, ${NOW}, 1)`,
      sql`insert into ai_messages (id, tenant_id, dialog_id, role, text, channel, created_at) values (${`m_${mark}`}, ${id}, ${`d_${mark}`}, 'user', ${mark}, 'app', 1)`,
      sql`insert into stock_overrides values (${id}, 'v_calm_150', 5, ${tgId})`,
    ]);
    return { id, tgId, customer, order };
  };
  return { a: await make(1, "AAAA"), b: await make(2, "BBBB") };
}

describe("AC-06: shops do not see each other", () => {
  it("every reading function returns only its own shop's rows, also when asked for the other's ids", async () => {
    const { db } = createTestDb();
    const { a, b } = await twoShops(db);
    const range = { from: 0, to: NOW * 2 };
    const calls: Record<string, (id: string, other: typeof a) => Promise<unknown>> = {
      "tenants.getTenant": (id) => tenants.getTenant(db, id),
      "customers.findCustomer": (id, o) => Promise.all([customers.findCustomer(db, id, o.tgId), customers.findCustomer(db, id, id === a.id ? a.tgId : b.tgId)]),
      "catalog.readCatalog": (id) => catalog.readCatalog(db, id),
      "catalog.readProduct": (id) => catalog.readProduct(db, id, "p_calm"),
      "content.readPromos": (id) => content.readPromos(db, id),
      "content.readKb": (id) => content.readKb(db, id),
      "content.readBanners": (id) => content.readBanners(db, id),
      "carts.getCart": (id, o) => Promise.all([carts.getCart(db, id, o.customer.id), carts.getCart(db, id, (id === a.id ? a : b).customer.id)]),
      "orders.getOrder": (id, o) => Promise.all([orders.getOrder(db, id, o.order.id), orders.getOrder(db, id, (id === a.id ? a : b).order.id)]),
      "orders.listOrders": (id) => orders.listOrders(db, id, {}),
      "orders.customerOrders": (id, o) => Promise.all([orders.customerOrders(db, id, o.customer.id), orders.customerOrders(db, id, (id === a.id ? a : b).customer.id)]),
      "favorites.listFavorites": (id, o) => Promise.all([favorites.listFavorites(db, id, o.customer.id), favorites.listFavorites(db, id, (id === a.id ? a : b).customer.id)]),
      "dialogs.listDialogs": (id) => dialogs.listDialogs(db, id, {}),
    };
    for (const [name, call] of Object.entries(calls)) {
      for (const [own, other, mine, foreign] of [[a, b, "AAAA", "BBBB"], [b, a, "BBBB", "AAAA"]] as const) {
        const found = JSON.stringify(await call(own.id, other));
        if (name !== "tenants.getTenant") expect(found, name).toContain(mine);
        expect(found, name).not.toContain(foreign);
        expect(found, name).not.toContain(other.id);
      }
    }
    // Answers without words: numbers.
    expect((await catalog.readStock(db, a.id, ["v_calm_150"])).get("v_calm_150")).toEqual({ stock: 23, reserved: 0 });
    expect((await stock.readOverrides(db, b.id)).get("v_calm_150")).toEqual({ stock: 5, reserved: 2 });
    expect(await content.customerPromoUses(db, a.id, "promo_welcome10", b.customer.id)).toBe(0);
    expect(await content.customerPromoUses(db, b.id, "promo_welcome10", b.customer.id)).toBe(1);
    expect(await content.promoUseCounts(db, a.id, ["promo_welcome10"])).toEqual(new Map([["promo_welcome10", 1]]));
    expect((await content.readPromos(db, a.id)).find((p) => p.code === "WELCOME10")!.usedCount).toBe(1);
    expect(await orders.orderHistory(db, a.id, b.order.id)).toEqual([]);
    expect([await carts.cartCount(db, a.id, a.customer.id), await carts.cartCount(db, a.id, b.customer.id)]).toEqual([1, 0]);
    expect(await tenants.teamToNotify(db, b.id)).toEqual([{ tgId: 2, lang: "uk" }]);
    expect(await orders.statsRows(db, a.id, range)).toMatchObject({ orders: [{ id: a.order.id }], items: [{ qty: 1 }], dialogs: { total: 1, handedOver: 0 } });
    expect([await tenants.memberRole(db, a.id, a.tgId), await tenants.memberRole(db, a.id, b.tgId)]).toEqual(["owner", null]);
  });

  it("every writing function changes only its own shop", async () => {
    const t = createTestDb();
    const { a, b } = await twoShops(t.db);
    const all = () =>
      Object.values(schema)
        .filter((x) => is(x, SQLiteTable))
        .map((x) => getTableConfig(x as SQLiteTable))
        .filter((c) => !GLOBAL_TABLES.includes(c.name) || c.name === "tenants")
        .map((c) => [c.name, t.sqlite.prepare(`select * from ${c.name} where ${c.name === "tenants" ? "id" : "tenant_id"} = ?`).all(b.id)]);
    const before = JSON.stringify(all());
    await tenants.touchTenant(t.db, a.id, NOW * 2);
    await demo.countDemoChanges(t.db, a.id, 1, 100);
    await carts.setCartItem(t.db, a.id, a.customer.id, "v_calm_150", 7, NOW + 9);
    await carts.setCartItem(t.db, a.id, a.customer.id, "v_calm_150", 0, NOW + 9);
    await carts.setCartPromo(t.db, a.id, a.customer.id, null, NOW + 9);
    await rawBatch(t.db, stock.moveStockSql(a.id, [{ variantId: "v_calm_150", qty: 3 }], "sell", null));
    await sections.copySections(t.db, a.id, preset(), ["products", "kb", "promos", "banners"]);
    // Asked with the other shop's cart: nothing of it may change either.
    await carts.setCartItem(t.db, a.id, b.customer.id, "v_calm_150", 9, NOW + 9).catch(() => null);
    await carts.setCartPromo(t.db, a.id, b.customer.id, "STOLEN", NOW + 9).catch(() => null);
    await carts.setCartItems(t.db, a.id, b.customer.id, [{ variantId: "v_calm_150", qty: 9 }], NOW + 9).catch(() => null);
    await customers.setCustomer(t.db, a.id, b.customer.id, { newsOptIn: true });
    await favorites.removeFavorite(t.db, a.id, b.customer.id, "p_BBBB");
    const theirs = (await orders.getOrder(t.db, b.id, b.order.id))!;
    const theirCart = (await carts.getCart(t.db, b.id, b.customer.id))!;
    for (const sqls of [
      orders.moveOrderSql(a.id, theirs, "cancelled", { byTgId: 1, now: NOW }),
      customers.rememberContactSql(a.id, b.customer.id, { name: "X", phone: "X", delivery: "{}" }),
      carts.emptyCartSql(a.id, theirCart, NOW + 9),
      content.usePromoSql(a.id, "WELCOME10", "promo_welcome10", a.customer.id, a.order.id, NOW),
    ]) await rawBatch(t.db, sqls).catch(() => null);
    expect(JSON.stringify(all())).toBe(before);
  });

  it("every repository function takes tenantId, except the listed ones", () => {
    const dir = "src/db/repos";
    const found: string[] = [];
    for (const file of readdirSync(dir)) {
      for (const [, name, params] of readFileSync(`${dir}/${file}`, "utf8").matchAll(/export (?:async )?function (\w+)\(([^)]*)/g)) {
        if (!/^(db: Db, )?tenantId: string/.test(params!)) found.push(name!);
      }
    }
    expect(found.sort()).toEqual([...WITHOUT_TENANT].sort());
  });

  it("every table has tenant_id, except the global ones", () => {
    const without = Object.values(schema)
      .filter((t) => is(t, SQLiteTable))
      .filter((t) => !Object.values(getTableColumns(t as SQLiteTable)).some((c) => c.name === "tenant_id" && c.notNull))
      .map((t) => getTableConfig(t as SQLiteTable).name);
    expect(without.sort()).toEqual(GLOBAL_TABLES);
  });
});

describe("roles", () => {
  it("the manager gets orders, stock and chats; the rest is the owner's (02-prd §6.3)", () => {
    const of = (role: "owner" | "manager" | null) => (Object.keys(SECTION_ROLE) as AdminSection[]).filter((s) => canUse(role, s));
    expect(of("manager")).toEqual(["orders", "stock", "dialogs"]);
    expect(of("owner")).toHaveLength(11);
    expect(of(null)).toEqual([]);
    expect(() => requireRole(null, "manager")).toThrow("FORBIDDEN");
    expect(() => requireRole("manager", "owner")).toThrow("OWNER_ONLY");
    expect(() => requireRole("owner", "manager")).not.toThrow();
  });

  it("the demo's role switch gives nothing to a stranger and nothing in production", () => {
    expect(effectiveRole({ mode: "demo", demoView: "owner" }, null, 5, "")).toBeNull();
    expect(effectiveRole({ mode: "demo", demoView: "manager" }, "owner", 5, "5")).toBe("manager");
    expect(effectiveRole({ mode: "production", demoView: "owner" }, null, 5, "")).toBeNull();
    expect(effectiveRole({ mode: "production", demoView: "buyer" }, "manager", 5, " 5, x")).toBe("owner");
  });
});
