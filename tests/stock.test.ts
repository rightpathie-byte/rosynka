import { describe, expect, it } from "vitest";
import { ApiError } from "../src/core/http/errors";
import { placeOrder } from "../src/data/placeOrder";
import { dataSourceFor, type Shop } from "../src/data/source";
import { rawBatch } from "../src/db/batch";
import { ensureCustomer } from "../src/db/repos/customers";
import { listOrders } from "../src/db/repos/orders";
import { copySections } from "../src/db/repos/sections";
import { moveStockSql, stockFailure } from "../src/db/repos/stock";
import { insertUser } from "../src/db/repos/users";
import { availability, available, shortages, type StockMove } from "../src/shop/stock";
import { createTestDb, type TestDb } from "./helpers/d1";
import { buy, lineOf, NOW, orderOf, preset, productionShop, TZ, visit } from "./helpers/shop";

const VITAMIN_C = "v_vitaminc_30"; // 2 in the preset

describe("stock", () => {
  it("ST-01: available = stock − reserved; «Залишилось N» from 3 down, «Закінчився» at 0", () => {
    expect(available({ stock: 10, reserved: 4 })).toBe(6);
    expect(availability({ stock: 10, reserved: 6 })).toEqual({ state: "in_stock" });
    expect(availability({ stock: 10, reserved: 7 })).toEqual({ state: "low", left: 3 });
    expect(availability({ stock: 2, reserved: 2 })).toEqual({ state: "sold_out" });
    expect(shortages([{ variantId: "a", qty: 3 }, { variantId: "gone", qty: 1 }], new Map([["a", { stock: 2, reserved: 0 }]]))).toEqual([
      { variantId: "a", wanted: 3, available: 2 },
      { variantId: "gone", wanted: 1, available: 0 },
    ]);
  });

  describe("ST-05: last unit, two buyers at the same time", () => {
    /** Both buyers have seen «1 left» before either of them writes. */
    async function race(t: TestDb, shop: Shop, status: "new" | "pending_payment") {
      const { db } = t;
      const people = [{ tgId: 501, firstName: "A", username: null, lang: "uk" as const }, { tgId: 502, firstName: "B", username: null, lang: "en" as const }];
      await rawBatch(db, people.flatMap((p) => insertUser(p, NOW)));
      const buyers = [await ensureCustomer(db, shop.id, people[0]!, NOW), await ensureCustomer(db, shop.id, people[1]!, NOW)];
      // One of the two pieces goes first.
      await rawBatch(db, moveStockSql(shop.id, [{ variantId: VITAMIN_C, qty: 1 }], "sell", shop.mode === "production" ? null : new Map([[VITAMIN_C, { stock: 2, reserved: 0 }]])));
      const source = dataSourceFor(db, shop, NOW, TZ);
      const seen = await Promise.all(buyers.map(() => source.stock(shop, [VITAMIN_C])));
      expect(seen.map((s) => available(s.get(VITAMIN_C)!))).toEqual([1, 1]);

      // The first line is in stock: it must not stay taken by the buyer who lost.
      const results = await Promise.allSettled(
        buyers.map((b) => placeOrder(db, shop, orderOf(b, { status }), [lineOf("v_calm_150", 2), lineOf(VITAMIN_C, 1)], b.tgId, TZ)),
      );
      const lost = results.filter((r) => r.status === "rejected");
      expect(lost).toHaveLength(1);
      expect(lost[0]!.reason).toBeInstanceOf(ApiError);
      expect(lost[0]!.reason).toMatchObject({ code: "OUT_OF_STOCK", details: { items: [{ variantId: VITAMIN_C, wanted: 1, available: 0 }] } });

      const { orders } = await listOrders(db, shop.id, {});
      expect(orders).toHaveLength(1);
      expect(orders[0]!.items).toHaveLength(2);
      const count = (table: string) => (t.sqlite.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;
      expect([count("orders"), count("order_events"), count("order_items")]).toEqual([1, 1, 2]);
      const after = await source.stock(shop, [VITAMIN_C, "v_calm_150"]);
      expect(after.get(VITAMIN_C)).toEqual(status === "new" ? { stock: 0, reserved: 0 } : { stock: 1, reserved: 1 });
      expect(after.get("v_calm_150")).toEqual(status === "new" ? { stock: 22, reserved: 0 } : { stock: 24, reserved: 2 });
    }

    for (const status of ["new", "pending_payment"] as const) {
      it(`production (variants), ${status}`, async () => {
        const t = createTestDb();
        await race(t, await productionShop(t.db), status);
      });
      it(`demo (stock_overrides), ${status}`, async () => {
        const t = createTestDb();
        await race(t, (await visit(t.db, 1)).tenant, status);
      });
    }
  });

  it("ST-07: the first demo purchase makes an override from the preset; other visitors see the preset", async () => {
    const t = createTestDb();
    const [a, b] = [await visit(t.db, 1), await visit(t.db, 2)];
    await buy(t.db, a, VITAMIN_C, 1);
    expect(t.sqlite.prepare("select * from stock_overrides").all().map((r) => ({ ...r }))).toEqual([{ tenant_id: a.tenant.id, variant_id: VITAMIN_C, stock: 1, reserved: 0 }]);

    const level = async ({ tenant }: typeof a) => {
      const source = dataSourceFor(t.db, tenant, NOW, TZ);
      const inCatalog = (await source.catalog(tenant)).products.find((p) => p.id === "p_vitaminc")!.variants[0]!.stock;
      const alone = (await source.product(tenant, "p_vitaminc"))!.variants[0]!.stock;
      return [inCatalog, alone, (await source.stock(tenant, [VITAMIN_C])).get(VITAMIN_C)!.stock];
    };
    expect(await level(a)).toEqual([1, 1, 1]);
    expect(await level(b)).toEqual([2, 2, 2]);
    expect(preset().products.find((p) => p.id === "p_vitaminc")!.variants[0]!.stock).toBe(2);
  });

  it("every move changes both numbers as in 08-payments §6.2", async () => {
    const t = createTestDb();
    const { id } = await productionShop(t.db);
    const move = async (m: StockMove, qty: number) => {
      await rawBatch(t.db, moveStockSql(id, [{ variantId: "v_aqua_50", qty }], m, null));
      const r = t.sqlite.prepare("select stock, reserved from variants where id = 'v_aqua_50'").get()!;
      return [r.stock, r.reserved];
    };
    expect(await move("reserve", 3)).toEqual([19, 3]);
    expect(await move("pay", 2)).toEqual([17, 1]);
    expect(await move("release", 1)).toEqual([17, 0]);
    expect(await move("sell", 4)).toEqual([13, 0]);
    expect(await move("restock", 4)).toEqual([17, 0]);
    await expect(move("release", 1)).rejects.toSatisfy((e) => stockFailure(e) === "out_of_stock");
  });

  it("the CHECK is in both tables", () => {
    const t = createTestDb();
    t.sqlite.exec("pragma foreign_keys = off");
    for (const [stock, reserved] of [[-1, 0], [1, -1], [1, 2]]) {
      expect(() => t.sqlite.exec(`insert into stock_overrides values ('t', 'v', ${stock}, ${reserved})`)).toThrow(/stock_overrides_stock_ck/);
      expect(() =>
        t.sqlite.exec(`insert into variants (id, tenant_id, product_id, label_uk, label_en, amount, unit, price, stock, reserved, sort) values ('v', 't', 'p', '', '', 1, 'ml', 1, ${stock}, ${reserved}, 1)`),
      ).toThrow(/variants_stock_ck/);
    }
  });

  it("products copied to D1 between reading the shop and ordering: the order goes to the copy", async () => {
    const t = createTestDb();
    const v = await visit(t.db, 1);
    await buy(t.db, v, VITAMIN_C, 1);
    expect(await copySections(t.db, v.tenant.id, preset(), ["products"])).toBe(true);
    expect(await copySections(t.db, v.tenant.id, preset(), ["products"])).toBe(false);
    expect(v.tenant.materialized).toBe(0); // what the request still believes
    await buy(t.db, v, VITAMIN_C, 1);
    expect({ ...t.sqlite.prepare("select stock, reserved from variants where id = ?").get(VITAMIN_C) }).toEqual({ stock: 0, reserved: 0 });
    expect(t.sqlite.prepare("select * from stock_overrides").all()).toEqual([]);
  });

  it("a deleted variant can't be ordered", async () => {
    const t = createTestDb();
    const shop = await productionShop(t.db);
    const customer = await ensureCustomer(t.db, shop.id, { tgId: 1, firstName: "A" }, NOW);
    t.sqlite.exec("delete from variants where id = 'v_lip_10'");
    await expect(placeOrder(t.db, shop, orderOf(customer), [lineOf("v_lip_10", 1)], 1, TZ)).rejects.toMatchObject({
      code: "OUT_OF_STOCK",
      details: { items: [{ variantId: "v_lip_10", wanted: 1, available: 0 }] },
    });
    expect(t.sqlite.prepare("select * from orders").all()).toEqual([]);
  });
});
