import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { CheckoutBody, QuoteDto } from "../shared/types";
import { clock } from "../src/core/clock";
import { moveOrder } from "../src/data/moveOrder";
import { getOrder } from "../src/db/repos/orders";
import { copySections } from "../src/db/repos/sections";
import { getTenant } from "../src/db/repos/tenants";
import { deliveryEta } from "../src/shop/eta";
import { IHOR, OLENA, testApi, type Call, type TestApi } from "./helpers/api";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { buy, NOW, preset, productionShop, TZ, visit } from "./helpers/shop";

let tg: FakeTelegram;
let api: TestApi;
let olena: Call;
const realNow = clock.now;
beforeAll(async () => {
  tg = await startFakeTelegram();
});
afterAll(() => tg.close());
beforeEach(() => {
  tg.calls.length = 0;
  api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot });
  olena = api.as(OLENA);
});
afterEach(() => {
  clock.now = realNow;
});

const put = (call: Call, variantId: string, qty: number) => call("PUT", `/cart/items/${variantId}`, { qty });
const quote = async (call: Call, delivery = "pickup"): Promise<QuoteDto> => (await call("POST", "/checkout/quote", { delivery })).body;
const bodyOf = (q: QuoteDto, over: Partial<CheckoutBody> = {}): CheckoutBody => ({
  contact: { name: "Олена Коваль", phone: "+380671234567" },
  delivery: { type: "pickup" },
  payment: "cod",
  quoteHash: q.hash,
  seen: q.cart.items.map(({ variantId, price }) => ({ variantId, price })),
  ...over,
});
const NP: CheckoutBody["delivery"] = { type: "nova_poshta", city: { ref: "c1", name: "Київ" }, warehouse: { name: "Відділення №1" } };
const sandbox = () => (api.t.sqlite.prepare("select id from tenants limit 1").get() as { id: string }).id;
const stockOf = async (id: string, call = olena) =>
  (await call("GET", "/catalog")).body.products.flatMap((p: { variants: { id: string; stock: number }[] }) => p.variants).find((v: { id: string }) => v.id === id)?.stock;
const inD1 = async (sql: string) => {
  await copySections(api.t.db, sandbox(), preset(), ["products", "promos"]);
  api.t.sqlite.exec(sql);
};
const count = (table: string) => (api.t.sqlite.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;

describe("cart", () => {
  it("B-07: lines, sums and the way to free delivery; 0 removes a line", async () => {
    await put(olena, "v_calm_150", 2);
    const { body } = await put(olena, "v_barrier_50", 1);
    expect(body.cart).toMatchObject({ count: 3, totals: { itemsTotal: 126_000, total: 126_000, deliveryCost: null, toFreeDelivery: 24_000 } });
    expect((await put(olena, "v_calm_150", 0)).body.cart.items.map((i: { variantId: string }) => i.variantId)).toEqual(["v_barrier_50"]);
    expect((await olena("GET", "/me")).body.me.cartCount).toBe(1);
    expect((await api.as(IHOR)("GET", "/cart")).body.cart.items).toEqual([]);
  });

  it("more than there is → OUT_OF_STOCK with how many are left; unknown → 404; not a number → VALIDATION", async () => {
    const r = await put(olena, "v_vitaminc_30", 3);
    expect([r.status, r.body.error.details.items[0]]).toMatchObject([409, { variantId: "v_vitaminc_30", wanted: 3, available: 2 }]);
    expect((await put(olena, "v_nope", 1)).status).toBe(404);
    expect((await put(olena, "v_calm_150", 1.5)).status).toBe(422);
    expect(count("cart_items")).toBe(0);
  });

  it("promo codes: each refusal has its reason and leaves the code that works", async () => {
    await put(olena, "v_calm_150", 2);
    const promo = (code: string) => olena("PUT", "/cart/promo", { code });
    expect((await promo(" welcome10 ")).body).toMatchObject({ replaced: null, cart: { promo: { code: "WELCOME10", problem: null }, totals: { discount: 6_800, total: 61_200 } } });
    const refused = async (code: string) => (await promo(code)).body.error.details;
    expect(await refused("GLOW200")).toMatchObject({ reason: "min_total", minTotal: 120_000, amount: 52_000 });
    expect(await refused("WINTER15")).toMatchObject({ reason: "category", categoryId: "c_creams" });
    expect(await refused("SUMMER25")).toMatchObject({ reason: "expired" });
    expect(await refused("NOPE")).toMatchObject({ reason: "not_found" });
    expect((await olena("GET", "/cart")).body.cart.promo.code).toBe("WELCOME10");
    await put(olena, "v_barrier_50", 1);
    expect((await promo("GLOW200")).body).toMatchObject({ replaced: "WELCOME10", cart: { totals: { discount: 20_000 } } });
    expect((await olena("DELETE", "/cart/promo")).body.cart.promo).toBeNull();
  });

  it("CK-04: a product hidden by the owner is marked and not counted (E-18)", async () => {
    await put(olena, "v_calm_150", 1);
    await put(olena, "v_barrier_50", 1);
    await inD1("update products set visible = 0 where id = 'p_calm'");
    const { cart } = (await olena("GET", "/cart")).body;
    expect(cart.items.map((i: { state: string }) => i.state).sort()).toEqual(["gone", "ok"]);
    expect(cart).toMatchObject({ count: 1, totals: { total: 58_000 } });
    expect((await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order.items).toHaveLength(1);
  });
});

describe("checkout", () => {
  it("CK-01: the quote has sums, the delivery days and a hash", async () => {
    await put(olena, "v_calm_150", 2);
    const q = await quote(olena, "nova_poshta");
    // Saturday: sent on Monday the 21st.
    expect(q).toMatchObject({ cart: { totals: { total: 68_000 } }, eta: { from: "2026-12-22", to: "2026-12-24" }, contact: { name: "Олена", phone: "" }, lastDelivery: null });
    expect(q.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await quote(olena)).eta).toBeNull();
  });

  it("delivery days: today before 16:00 on a working day, otherwise the next one", () => {
    expect(deliveryEta(Date.UTC(2026, 11, 21, 13, 59), TZ)).toEqual({ from: "2026-12-22", to: "2026-12-24" });
    expect(deliveryEta(Date.UTC(2026, 11, 21, 14, 0), TZ)).toEqual({ from: "2026-12-23", to: "2026-12-25" });
    expect(deliveryEta(Date.UTC(2026, 11, 25, 15), TZ)).toEqual({ from: "2026-12-29", to: "2026-12-31" });
  });

  it("B-10: payment on delivery: the order, an empty cart, messages to the buyer and the team", async () => {
    await put(olena, "v_calm_150", 2);
    const r = await olena("POST", "/checkout", bodyOf(await quote(olena), { comment: " Подзвоніть <b> " }));
    expect(r.body.order).toMatchObject({ no: 1001, status: "new", paymentMethod: "cod", total: 68_000, comment: "Подзвоніть <b>", items: [{ variantId: "v_calm_150", qty: 2 }] });
    expect((await olena("GET", "/cart")).body.cart.items).toEqual([]);
    const [buyer, team] = tg.calls.map((c) => String(c.body.text).replace(/\u00a0/g, " "));
    expect(tg.calls.map((c) => c.body.chat_id)).toEqual([OLENA.id, OLENA.id]);
    expect(buyer).toContain("<b>Замовлення № 1001 прийнято</b>\n<blockquote>№ 1001 · ");
    expect(buyer).toContain(" × 2\nСамовивіз: ");
    expect(buyer).toContain("</blockquote>\nОплата при отриманні: 680 ₴. Менеджер скоро підтвердить.");
    expect(team).toContain("<b>Нове замовлення № 1001 · 680 ₴</b>\n<blockquote>Олена Коваль · +380671234567\n");
    expect(team).toContain("<i>Демо: так отримає менеджер магазину.</i>");
    expect(tg.calls[0]!.body.reply_markup).toMatchObject({ inline_keyboard: [[{ web_app: { url: `https://shop.test/#/orders/${r.body.order.id}` } }]] });
  });

  it("an order stays an order when the buyer has blocked the bot (E-17)", async () => {
    tg.fail = { code: 403, description: "Forbidden: bot was blocked by the user" };
    try {
      await put(olena, "v_calm_150", 1);
      expect((await olena("POST", "/checkout", bodyOf(await quote(olena)))).status).toBe(200);
      expect(api.t.sqlite.prepare("select bot_blocked from users").get()).toMatchObject({ bot_blocked: 1 });
    } finally {
      tg.fail = null;
    }
  });

  it("CK-02: a changed price → PRICE_CHANGED with both prices; the old hash is refused until the buyer agrees", async () => {
    await put(olena, "v_calm_150", 1);
    const old = bodyOf(await quote(olena));
    await inD1("update variants set price = 35000 where id = 'v_calm_150'");
    const r = await olena("POST", "/checkout", old);
    expect([r.status, r.body.error]).toMatchObject([409, { code: "PRICE_CHANGED", details: { total: 35_000, items: [{ variantId: "v_calm_150", old: 34_000, new: 35_000 }] } }]);
    expect(count("orders")).toBe(0);
    expect((await olena("POST", "/checkout", { ...old, quoteHash: r.body.error.details.hash })).body.order.total).toBe(35_000);
  });

  it("CK-03: a promo code that stopped working → PROMO_INVALID with the reason and the new sum", async () => {
    await put(olena, "v_calm_150", 1);
    await olena("PUT", "/cart/promo", { code: "WELCOME10" });
    const q = await quote(olena);
    await inD1("update promo_codes set active = 0");
    expect((await olena("POST", "/checkout", bodyOf(q))).body.error).toEqual({ code: "PROMO_INVALID", details: { code: "WELCOME10", reason: "inactive", total: 34_000 } });
    await olena("DELETE", "/cart/promo");
    expect((await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order).toMatchObject({ discount: 0, total: 34_000 });
  });

  it("CK-05: name, phone, city and branch are required; the comment is up to 500; online payment is not there yet", async () => {
    await put(olena, "v_calm_150", 1);
    const ok = bodyOf(await quote(olena));
    const bad: [Partial<Record<keyof CheckoutBody, unknown>>, string][] = [
      [{ contact: { name: " ", phone: "+380671234567" } }, "contact.name"],
      [{ contact: { name: "Олена", phone: "0671234567" } }, "contact.phone"],
      [{ delivery: { type: "nova_poshta", city: { name: "" }, warehouse: { name: "1" } } }, "delivery.city.name"],
      [{ delivery: { type: "nova_poshta", city: { name: "Київ" } } }, "delivery.warehouse"],
      [{ comment: "x".repeat(501) }, "comment"],
      [{ payment: "online" }, "payment"],
    ];
    for (const [over, field] of bad) {
      const r = await olena("POST", "/checkout", { ...ok, ...over });
      expect([r.status, r.body.error.details.fields], field).toEqual([422, [field]]);
    }
    expect(count("orders")).toBe(0);
  });

  it("CK-06: parallel orders of different buyers get different numbers; the same request twice makes one order", async () => {
    await productionShop(api.t.db);
    api.env.MODE = "production";
    const buyers = [OLENA, IHOR, { id: 103, first_name: "C" }, { id: 104, first_name: "D" }].map((u) => api.as(u));
    const bodies: CheckoutBody[] = [];
    for (const b of buyers) {
      await put(b, "v_calm_150", 1);
      bodies.push(bodyOf(await quote(b, "nova_poshta"), { delivery: NP })); // a new shop has no pickup point
    }
    const placed = await Promise.all(buyers.map((b, i) => b("POST", "/checkout", bodies[i])));
    expect(placed.map((r) => r.body.order.no).sort()).toEqual([1001, 1002, 1003, 1004]);

    const before = await stockOf("v_drink_150");
    await put(olena, "v_drink_150", 1);
    const twice = bodyOf(await quote(olena, "nova_poshta"), { delivery: NP });
    const [x, y] = await Promise.all([olena("POST", "/checkout", twice), olena("POST", "/checkout", twice)]);
    expect(x.body.order.id).toBe(y.body.order.id);
    expect((await olena("POST", "/checkout", twice)).body.order.id).toBe(x.body.order.id); // the answer was lost
    expect(count("orders")).toBe(5);
    expect(await stockOf("v_drink_150")).toBe(before - 1);
  });

  it("CK-07: the order keeps the name, size and price of its moment", async () => {
    await put(olena, "v_calm_150", 1);
    const { id, items } = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order;
    expect(items).toMatchObject([{ variantId: "v_calm_150", labelUk: "150 мл", price: 34_000, qty: 1 }]);
    await inD1("update products set name_uk = 'Інше'; update variants set price = 1, label_uk = 'x'; delete from product_images");
    expect((await olena("GET", `/orders/${id}`)).body.order.items).toEqual(items);
  });

  it("CK-08: the contact and delivery are there next time", async () => {
    await put(olena, "v_calm_150", 1);
    await olena("POST", "/checkout", bodyOf(await quote(olena, "nova_poshta"), { delivery: NP }));
    await put(olena, "v_calm_150", 1);
    expect(await quote(olena)).toMatchObject({ contact: { name: "Олена Коваль", phone: "+380671234567" }, lastDelivery: NP });
  });

  it("PM-07: a code is used by the order; WELCOME10 does not work a second time", async () => {
    await put(olena, "v_calm_150", 1);
    await olena("PUT", "/cart/promo", { code: "WELCOME10" });
    expect((await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order).toMatchObject({ promoCode: "WELCOME10", discount: 3_400, total: 30_600 });
    await put(olena, "v_calm_150", 1);
    expect((await olena("PUT", "/cart/promo", { code: "WELCOME10" })).body.error.details.reason).toBe("already_used");
  });

  for (const copied of [false, true]) {
    it(`PM-10: a cancelled order gives its code back (${copied ? "D1" : "preset"})`, async () => {
      await put(olena, "v_calm_150", 1);
      if (copied) await inD1("select 1");
      const used = () => (api.t.sqlite.prepare("select used_count as n from promo_codes where code = 'WELCOME10'").get() as { n: number } | undefined)?.n;
      await olena("PUT", "/cart/promo", { code: "WELCOME10" });
      const first = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order;
      expect([used(), count("promo_uses")]).toEqual([copied ? 1 : undefined, 1]);
      await olena("POST", `/orders/${first.id}/cancel`);
      expect([used(), count("promo_uses")]).toEqual([copied ? 0 : undefined, 0]);
      await put(olena, "v_calm_150", 1);
      expect((await olena("PUT", "/cart/promo", { code: "WELCOME10" })).status).toBe(200);
      const second = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body.order;
      expect(second.discount).toBe(3_400);
      // The first order, cancelled once more, does not free the code of the second one.
      await olena("POST", `/orders/${first.id}/cancel`);
      expect(count("promo_uses")).toBe(1);
    });
  }
});

describe("stock and orders", () => {
  it("ST-06: 3 in the cart, 2 left → OUT_OF_STOCK with available: 2 (E-01a)", async () => {
    await put(olena, "v_calm_150", 3);
    const q = await quote(olena);
    await inD1("update variants set stock = 2 where id = 'v_calm_150'");
    for (const r of [await olena("POST", "/checkout/quote", { delivery: "pickup" }), await olena("POST", "/checkout", bodyOf(q))]) {
      expect(r.body.error).toMatchObject({ code: "OUT_OF_STOCK", details: { items: [{ variantId: "v_calm_150", wanted: 3, available: 2 }] } });
    }
    expect((await put(olena, "v_calm_150", 2)).status).toBe(200);
  });

  for (const copied of [false, true]) {
    it(`ST-04: payment on delivery takes the goods at once, a cancellation gives them back (${copied ? "D1" : "preset"})`, async () => {
      await put(olena, "v_calm_150", 2);
      if (copied) await inD1("select 1");
      const before = await stockOf("v_calm_150");
      const { order } = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body;
      expect(await stockOf("v_calm_150")).toBe(before - 2);
      tg.calls.length = 0;
      const r = await olena("POST", `/orders/${order.id}/cancel`);
      expect(r.body.order).toMatchObject({ status: "cancelled", cancelReason: "request", events: [{ status: "new" }, { status: "cancelled" }] });
      expect(await stockOf("v_calm_150")).toBe(before);
      expect(tg.calls[0]!.body.text).toContain("Причина: на ваше прохання.");
      const again = await olena("POST", `/orders/${order.id}/cancel`);
      expect([again.status, again.body.error.code]).toEqual([409, "ORDER_NOT_CANCELLABLE"]);
      expect(await stockOf("v_calm_150")).toBe(before);
    });
  }

  it("OR-02: a confirmed order can't be cancelled by the buyer; two cancellations at once give the goods back once", async () => {
    await put(olena, "v_calm_150", 1);
    const before = await stockOf("v_calm_150");
    const { order } = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body;
    api.t.sqlite.exec("update orders set status = 'confirmed'");
    expect((await olena("POST", `/orders/${order.id}/cancel`)).body.error.code).toBe("ORDER_NOT_CANCELLABLE");
    api.t.sqlite.exec("update orders set status = 'new'");
    await Promise.all([olena("POST", `/orders/${order.id}/cancel`), olena("POST", `/orders/${order.id}/cancel`)]);
    expect(await stockOf("v_calm_150")).toBe(before);
    expect(count("order_events")).toBe(2);
  });

  it("ST-03: an expired order gives its reserve back; a cancelled paid one returns to the stock", async () => {
    const v = await visit(api.t.db, OLENA.id);
    const row = () => ({ ...api.t.sqlite.prepare("select stock, reserved from stock_overrides").get() });
    const held = await buy(api.t.db, v, "v_vitaminc_30", 2, { status: "pending_payment", paymentMethod: "online" });
    expect(row()).toEqual({ stock: 2, reserved: 2 });
    const move = async (id: string, to: "new" | "expired" | "cancelled", actor: "system" | "staff") =>
      moveOrder(api.t.db, v.tenant, (await getOrder(api.t.db, v.tenant.id, id))!, to, { actor, byTgId: null, now: NOW, tz: TZ });
    await move(held.id, "expired", "system");
    expect(row()).toEqual({ stock: 2, reserved: 0 });
    const paid = await buy(api.t.db, v, "v_vitaminc_30", 2, { status: "pending_payment", paymentMethod: "online" });
    await move(paid.id, "new", "system");
    expect(row()).toEqual({ stock: 0, reserved: 0 });
    await expect(move(held.id, "new", "system")).rejects.toMatchObject({ code: "OUT_OF_STOCK" }); // E-06: nothing left
    await move(paid.id, "cancelled", "staff");
    expect(row()).toEqual({ stock: 2, reserved: 0 });
    expect((await getTenant(api.t.db, v.tenant.id))!.materialized).toBe(0);
  });

  it("AC-07: only own orders: somebody else's → 404 to read, cancel and repeat", async () => {
    await productionShop(api.t.db);
    api.env.MODE = "production";
    await put(olena, "v_calm_150", 1);
    const { order } = (await olena("POST", "/checkout", bodyOf(await quote(olena, "nova_poshta"), { delivery: NP }))).body;
    const ihor = api.as(IHOR);
    await put(ihor, "v_calm_150", 1);
    const tries = [["GET", `/orders/${order.id}`], ["POST", `/orders/${order.id}/cancel`], ["POST", `/cart/reorder/${order.id}`]] as const;
    for (const [method, path] of tries) expect((await ihor(method, path)).status, path).toBe(404);
    expect((await ihor("GET", "/orders")).body.orders).toEqual([]);
    expect((await olena("GET", "/orders")).body.orders).toMatchObject([{ no: 1001 }]);
  });

  it("CK-09: repeat an order: what is sold out and what costs otherwise", async () => {
    for (const id of ["v_calm_150", "v_drink_150", "v_vitaminc_30"]) await put(olena, id, 2);
    const { order } = (await olena("POST", "/checkout", bodyOf(await quote(olena)))).body;
    await inD1("update variants set price = 41000 where id = 'v_drink_150'; update variants set stock = 1 where id = 'v_calm_150'");
    const { body } = await olena("POST", `/cart/reorder/${order.id}`);
    expect(body).toMatchObject({ added: 2, of: 3, prices: [{ variantId: "v_drink_150", new: 41_000 }] });
    expect(body.soldOut).toHaveLength(1);
    expect(Object.fromEntries(body.cart.items.map((i: { variantId: string; qty: number }) => [i.variantId, i.qty]))).toEqual({ v_calm_150: 1, v_drink_150: 2 });
  });
});
