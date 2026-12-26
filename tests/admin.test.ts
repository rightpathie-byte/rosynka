// The admin part's API: roles, orders, stock (stage 6).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminOrderDto, CheckoutBody, QuoteDto } from "../shared/types";
import { clock } from "../src/core/clock";
import { rawBatch } from "../src/db/batch";
import { countByStatus, orderPeople } from "../src/db/repos/orders";
import { setStockSql } from "../src/db/repos/stock";
import { setDemoView } from "../src/db/repos/tenants";
import { summary } from "../src/shop/stats";
import { sql } from "drizzle-orm";
import { IHOR, OLENA, testApi, type Call, type TestApi } from "./helpers/api";
import { installFakeMono, MONO_TOKEN, type FakeMono } from "./helpers/fakeMono";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { NOW, preset, productionShop } from "./helpers/shop";

const realNow = clock.now;
let tg: FakeTelegram;
let mono: FakeMono;
let api: TestApi;
let olena: Call;
beforeAll(async () => void (tg = await startFakeTelegram()));
afterAll(() => tg.close());
beforeEach(() => {
  tg.calls.length = 0;
  api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, MONO_TOKEN });
  mono = installFakeMono();
  olena = api.as(OLENA);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  mono.restore();
  clock.now = realNow;
  vi.restoreAllMocks();
});

const NP = { type: "nova_poshta" as const, city: { name: "Київ" }, warehouse: { name: "Відділення №1" } };
const TTN = "20450123456789";
const one = <T>(q: string) => api.t.sqlite.prepare(q).get() as T;
const told = () => tg.calls.filter((c) => c.method === "sendMessage");
const texts = () => told().map((c) => String(c.body.text));
const as = (view: string, call = olena) => call("POST", "/demo/view", { view });

async function order(over: Partial<CheckoutBody> = {}, qty = 1): Promise<AdminOrderDto> {
  await olena("PUT", "/cart/items/v_calm_150", { qty });
  const delivery = over.delivery ?? { type: "pickup" as const };
  const q: QuoteDto = (await olena("POST", "/checkout/quote", { delivery: delivery.type })).body;
  const { body } = await olena("POST", "/checkout", {
    contact: { name: "Олена Коваль", phone: "+380671234567" },
    delivery,
    payment: "cod",
    quoteHash: q.hash,
    seen: q.cart.items.map(({ variantId, price }) => ({ variantId, price })),
    ...over,
  });
  await as("manager");
  return (await olena("GET", `/admin/orders/${body.order.id}`)).body.order;
}
const move = (o: AdminOrderDto, body: object, call = olena) => call("POST", `/admin/orders/${o.id}/status`, { version: o.version, ...body });

describe("who may enter", () => {
  const OWNERS = ["products", "categories", "media", "promos", "kb", "broadcasts", "stats", "settings", "banners", "team", "sheets"];

  it("AC-03: a buyer gets FORBIDDEN everywhere, also where there is nothing", async () => {
    for (const path of ["home", "orders", "orders/x", "stock", "promos", "nothing"]) {
      expect(await olena("GET", `/admin/${path}`), path).toMatchObject({ status: 403, body: { error: { code: "FORBIDDEN" } } });
    }
    expect((await olena("PATCH", "/admin/stock/v_calm_150", { stock: 1, was: 24 })).status).toBe(403);
  });

  it("AC-04, DM-05: a manager is refused the owner's sections", async () => {
    await as("manager");
    for (const path of OWNERS) for (const method of ["GET", "POST"]) expect(await olena(method, `/admin/${path}`), path).toMatchObject({ status: 403, body: { error: { code: "OWNER_ONLY" } } });
  });

  it("AC-05: a manager works with orders and stock, and does not see the money of the day", async () => {
    await as("manager");
    for (const path of ["orders", "stock"]) expect((await olena("GET", `/admin/${path}`)).status).toBe(200);
    expect((await olena("GET", "/admin/home")).body.today).toBeNull();
    expect((await olena("GET", "/admin/nothing")).status).toBe(404);
  });

  it("F-A1: the demo's role switch changes the role and stays", async () => {
    expect((await olena("GET", "/me")).body.me).toMatchObject({ role: null, staff: true, demoView: "buyer" });
    expect((await as("owner")).body.me).toMatchObject({ role: "owner", demoView: "owner" });
    expect((await olena("GET", "/me")).body.me.role).toBe("owner");
    expect((await as("boss")).status).toBe(422);
    expect((await as("buyer")).body.me.role).toBeNull();
  });

  it("AC-11: a real shop has no role switch, and a stranger no way in", async () => {
    api = testApi({ MODE: "production" });
    const { id } = await productionShop(api.t.db, [OLENA.id]);
    const ihor = api.as(IHOR);
    expect((await as("owner", ihor)).status).toBe(404);
    expect((await ihor("GET", "/admin/home")).status).toBe(403);
    expect((await ihor("GET", "/me")).body.me).toMatchObject({ staff: false, demoView: null });
    expect((await api.as(OLENA)("GET", "/admin/home")).body.today).toEqual({ orders: 0, revenue: 0, average: 0 });
    await rawBatch(api.t.db, [sql`insert into memberships (tenant_id, tg_id, role, created_at) values (${id}, ${IHOR.id}, 'manager', 1)`]);
    expect((await ihor("GET", "/admin/orders")).status).toBe(200);
    expect((await ihor("GET", "/admin/team")).body.error.code).toBe("OWNER_ONLY");
  });
});

describe("home", () => {
  it("counts what waits and the owner's day", async () => {
    // Two orders of made-up buyers wait since the morning.
    await as("owner");
    const born = (await olena("GET", "/admin/home")).body;
    expect(born.waiting.orders).toBe(2);
    const o = await order({}, 2);
    await order();
    await as("owner");
    const low = preset().products.filter((p) => p.visible).flatMap((p) => p.variants).filter((v) => v.stock - v.reserved > 0 && v.stock - v.reserved <= 3).length;
    const { waiting, today } = (await olena("GET", "/admin/home")).body;
    expect(waiting).toEqual({ orders: 4, questions: 0, low });
    expect(today).toMatchObject({ orders: 4, revenue: born.today.revenue + 3 * o.items[0]!.price });
    await move(o, { to: "cancelled", reason: "request" });
    expect((await olena("GET", "/admin/home")).body).toMatchObject({ waiting: { orders: 3 }, today: { orders: 3 } });
  });

  it("revenue: without the unpaid and the cancelled", () => {
    const of = (status: "new" | "completed" | "cancelled" | "pending_payment" | "expired", total: number) => ({ status, total });
    expect(summary([of("new", 10_000), of("completed", 20_050), of("cancelled", 5), of("pending_payment", 5), of("expired", 5)])).toEqual({ orders: 2, revenue: 30_050, average: 15_000 });
    expect(summary([])).toEqual({ orders: 0, revenue: 0, average: 0 });
  });
});

describe("orders", () => {
  it("A-01: tabs with counts, search, the card", async () => {
    const o = await order({}, 2);
    const list = (q: string) => olena("GET", `/admin/orders?${q}`).then((r) => r.body);
    const { orders, counts, next } = await list("status=new");
    expect(orders[0]).toMatchObject({ id: o.id, no: 1001, contactName: "Олена Коваль", count: 2, status: "new" });
    expect([orders.length, counts.new, next]).toEqual([3, 3, null]);
    expect((await list("status=confirmed")).orders.every((x: { status: string }) => x.status === "confirmed")).toBe(true);
    expect((await list(`q=${encodeURIComponent("коваль")}`)).orders).toHaveLength(1);
    expect((await list("q=1002")).orders).toEqual([]);
    expect(o).toMatchObject({ version: 1, phone: "+380671234567", paid: false, refund: null, events: [{ status: "new", by: null }] });
    expect((await olena("GET", "/admin/orders/nope")).status).toBe(404);
    expect((await api.as(IHOR)("GET", `/admin/orders/${o.id}`)).status).toBe(403);
    await as("owner", api.as(IHOR));
    expect((await api.as(IHOR)("GET", `/admin/orders/${o.id}`)).status).toBe(404);
  });

  it("OR-02: the buyer can't cancel after the confirmation", async () => {
    const o = await order();
    expect((await move(o, { to: "confirmed" })).body.order.status).toBe("confirmed");
    expect((await olena("POST", `/orders/${o.id}/cancel`)).body.error.code).toBe("ORDER_NOT_CANCELLABLE");
  });

  it("OR-03: shipping by Nova Poshta needs 14 digits; a pickup has no number", async () => {
    let o: AdminOrderDto = (await move(await order({ delivery: NP }), { to: "confirmed" })).body.order;
    for (const ttn of [undefined, "", "123", "2045012345678a"]) expect((await move(o, { to: "shipped", ttn })).body.error).toEqual({ code: "VALIDATION", details: { fields: ["ttn"] } });
    tg.calls.length = 0;
    o = (await move(o, { to: "shipped", ttn: "20 4501 2345 6789" })).body.order;
    expect(o).toMatchObject({ status: "shipped", ttn: TTN });
    const buttons = (told()[0]!.body.reply_markup as { inline_keyboard: { text: string; url?: string }[][] }).inline_keyboard.flat();
    expect(buttons[0]).toEqual({ text: "Відстежити", url: `https://novaposhta.ua/tracking/?cargo_number=${TTN}` });
    expect(texts()[0]).toContain(`ТТН: ${TTN}`);
    expect((await move(o, { to: "completed" })).body.order).toMatchObject({ status: "completed", ttn: TTN });

    const p: AdminOrderDto = (await move(await order(), { to: "confirmed" })).body.order;
    expect((await move(p, { to: "shipped", ttn: TTN })).body.order).toMatchObject({ status: "shipped", ttn: null });
    expect(texts().at(-1)).toContain("чекає на вас");
  });

  it("OR-04: a cancellation needs a reason; the goods come back and the buyer reads why", async () => {
    const o = await order({}, 2);
    for (const reason of [undefined, "", "because", "other:", "other:  "]) expect((await move(o, { to: "cancelled", reason })).status, String(reason)).toBe(422);
    expect((await move(o, { to: "cancelled", reason: "other:тара пошкоджена <3" })).body.order).toMatchObject({ status: "cancelled", cancelReason: "other:тара пошкоджена <3" });
    expect(texts().at(-1)).toContain("Причина: інше: тара пошкоджена &lt;3.");
    expect(one("select stock, reserved from stock_overrides")).toEqual({ stock: 24, reserved: 0 });
  });

  it("OR-04: a paid order → the money goes back by itself", async () => {
    const o = await order({ payment: "online" });
    const { invoice_id } = one<{ invoice_id: string }>("select invoice_id from payments");
    const { body, headers } = mono.signed(mono.set(invoice_id, "success", { finalAmount: o.total }));
    const { app } = await import("../src/index");
    expect((await app.request("/pay/mono/webhook", { method: "POST", headers, body }, api.env)).status).toBe(200);
    const paid: AdminOrderDto = (await olena("GET", `/admin/orders/${o.id}`)).body.order;
    expect(paid).toMatchObject({ status: "new", paid: true, refund: null });
    mono.refundAnswer = "success";
    expect((await move(paid, { to: "cancelled", reason: "out_of_stock" })).body.order).toMatchObject({ status: "cancelled", refund: "pending" });
    expect(mono.calls.filter((c) => c === "cancel")).toHaveLength(1);
    expect((await olena("GET", `/admin/orders/${o.id}`)).body.order.refund).toBe("done");
  });

  it("F-A2: the team calls off an unpaid order: the hold ends, its page closes", async () => {
    const o = await order({ payment: "online" });
    expect(o.status).toBe("pending_payment");
    expect((await move(o, { to: "cancelled", reason: "no_contact" })).body.order.status).toBe("cancelled");
    expect(mono.calls).toContain("remove");
    expect(one("select stock, reserved from stock_overrides")).toEqual({ stock: 24, reserved: 0 });
  });

  it("OR-05: every change leaves a step with its author and tells the buyer", async () => {
    let o = await order();
    tg.calls.length = 0;
    for (const to of ["confirmed", "shipped", "completed"]) o = (await move(o, { to })).body.order;
    expect(o.events.map(({ status, by }) => [status, by])).toEqual([["new", null], ["confirmed", "Олена"], ["shipped", "Олена"], ["completed", "Олена"]]);
    expect(told()).toHaveLength(3);
    expect(one("select count(*) as n from scheduled_jobs where kind = 'order_msg'")).toEqual({ n: 4 });
  });

  it("OR-06: two people decide about one version → the second gets VERSION_CONFLICT and changes nothing", async () => {
    const o = await order();
    expect((await move(o, { to: "confirmed" })).status).toBe(200);
    expect(await move(o, { to: "cancelled", reason: "request" })).toMatchObject({ status: 409, body: { error: { code: "VERSION_CONFLICT" } } });
    expect((await olena("GET", `/admin/orders/${o.id}`)).body.order).toMatchObject({ status: "confirmed", version: 2 });
    const both = await Promise.all([1, 2].map(() => move({ ...o, version: 2 }, { to: "shipped" })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe("stock", () => {
  const set = (stock: number, was: number, id = "v_calm_150") => olena("PATCH", `/admin/stock/${id}`, { stock, was });

  it("A-03: every variant with its reserve; a new number is seen in the catalog", async () => {
    await order({ payment: "online" }, 2);
    const { rows } = (await olena("GET", "/admin/stock")).body;
    expect(rows).toHaveLength(preset().products.flatMap((p) => p.variants).length);
    expect(rows.find((r: { variantId: string }) => r.variantId === "v_calm_150")).toMatchObject({ stock: 24, reserved: 2, productId: "p_calm" });
    expect((await set(5, 24)).body).toEqual({ level: { stock: 5, reserved: 2 } });
    const card = (await olena("GET", "/products/p_calm")).body.product;
    expect(card.variants.find((v: { id: string }) => v.id === "v_calm_150").stock).toBe(3);
  });

  it("ST-08: less than the reserve → VALIDATION that says how much is held", async () => {
    await order({ payment: "online" }, 2);
    expect(await set(1, 24)).toMatchObject({ status: 422, body: { error: { code: "VALIDATION", details: { fields: ["stock"], reserved: 2 } } } });
    expect((await set(2, 24)).status).toBe(200);
    for (const bad of [-1, 1.5, 100_000]) expect((await set(bad, 2)).status).toBe(422);
    expect((await set(1, 1, "v_nothing")).status).toBe(404);
  });

  it("a sale made meanwhile is not overwritten", async () => {
    await order({}, 2);
    expect((await set(30, 24)).body.error.code).toBe("VERSION_CONFLICT");
    expect(one("select stock from stock_overrides")).toEqual({ stock: 22 });
    // The sale comes between the reading and the writing.
    const { id } = one<{ id: string }>("select id from tenants");
    const levels = new Map([["v_calm_150", { stock: 24, reserved: 0 }]]);
    const r = await rawBatch(api.t.db, setStockSql(id, "v_calm_150", { stock: 30, was: 24 }, levels));
    expect(r.at(-1)!.meta.changes).toBe(0);
  });

  it("a shop with its products in the database, and nobody else's", async () => {
    api = testApi({ MODE: "production" });
    const { id } = await productionShop(api.t.db, [OLENA.id]);
    olena = api.as(OLENA);
    expect((await set(7, 24)).body.level).toEqual({ stock: 7, reserved: 0 });
    expect(one("select stock from variants where id = 'v_calm_150'")).toEqual({ stock: 7 });
    await rawBatch(api.t.db, setStockSql("other", "v_calm_150", { stock: 1, was: 7 }, null));
    await setDemoView(api.t.db, id, "manager");
    expect(one("select v.stock, t.demo_view from variants v, tenants t where v.id = 'v_calm_150'")).toEqual({ stock: 7, demo_view: "buyer" });
  });
});

describe("AC-06: the new questions stay within the shop", () => {
  it("counts and names", async () => {
    const o = await order();
    const { customer_id } = one<{ customer_id: string }>("select customer_id from orders");
    expect(await countByStatus(api.t.db, "other")).toEqual({});
    expect(await orderPeople(api.t.db, "other", { id: o.id, customerId: customer_id })).toEqual({ history: [], buyer: null });
    expect(NOW).toBe(clock.now());
  });
});
