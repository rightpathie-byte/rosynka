// Stage 7: promo codes, banners, broadcasts, statistics.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { BroadcastForm, SavePromo } from "../shared/types";
import { app } from "../src";
import { BATCH, newsMessage, sendBroadcasts } from "../src/bot/broadcast";
import { clock } from "../src/core/clock";
import { countingD1 } from "../src/core/jobs/budget";
import { localDate } from "../src/core/time";
import { getDb } from "../src/db/client";
import { ensureCustomer, setCustomer } from "../src/db/repos/customers";
import { runScheduled } from "../src/scheduler";
import { shopStats } from "../src/shop/stats";
import { OLENA, testApi, type Call, type TestApi } from "./helpers/api";
import { WEBHOOK_SECRET } from "./helpers/env";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { NOW, productionShop, TZ } from "./helpers/shop";

const DAY = 24 * 3_600_000;
const realNow = clock.now;
let tg: FakeTelegram;
let api: TestApi;
let olena: Call;
beforeAll(async () => void (tg = await startFakeTelegram()));
afterAll(() => tg.close());
beforeEach(async () => {
  tg.calls.length = 0;
  tg.fail = null;
  api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, MEDIA_CHAT_ID: "-100500" });
  olena = api.as(OLENA);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  clock.now = realNow;
  vi.restoreAllMocks();
});
const at = (ms: number) => (clock.now = () => ms);
const owner = () => olena("POST", "/demo/view", { view: "owner" });
const one = <T = any>(q: string) => api.t.sqlite.prepare(q).get() as T;
const sent = () => tg.calls.filter((c) => c.method === "sendMessage" || c.method === "sendPhoto");

const PROMO: SavePromo = { code: " spring 10", type: "percent", value: 10, minTotal: null, categoryId: null, validUntil: "2026-12-31", maxUses: null, oncePerCustomer: false, active: true };

describe("A-04: promo codes", () => {
  beforeEach(owner);
  const list = async () => (await olena("GET", "/admin/promos")).body.promos as any[];

  it("a new code works in the cart at once and to the end of its last day", async () => {
    const { status, body } = await olena("POST", "/admin/promos", PROMO);
    expect(status).toBe(200);
    expect((await list()).find((p) => p.id === body.id)).toMatchObject({ code: "SPRING10", validUntil: "2026-12-31", expired: false, used: 0, ordersTotal: 0 });
    await olena("PUT", "/cart/items/v_calm_150", { qty: 1 });
    expect((await olena("PUT", "/cart/promo", { code: "spring10" })).status).toBe(200);
    api.t.sqlite.exec("update tenants set demo_day = '2027-01-01'"); // no nightly reset in between
    // 31 December 23:59 in Kyiv is 21:59 UTC.
    at(Date.UTC(2026, 11, 31, 21, 59));
    expect((await olena("PUT", "/cart/promo", { code: "spring10" })).status).toBe(200);
    at(Date.UTC(2026, 11, 31, 22, 1));
    expect((await olena("PUT", "/cart/promo", { code: "spring10" })).body.error.details.reason).toBe("expired");
  });

  it("refuses a taken code, a wrong percent, a date in the past, a category that is not there", async () => {
    const bad = async (over: Partial<SavePromo>) => (await olena("POST", "/admin/promos", { ...PROMO, ...over })).body.error.details;
    expect(await bad({ code: "welcome 10" })).toEqual({ fields: ["code"], reason: "taken" });
    for (const value of [0, 91, 10.5]) expect(await bad({ value }), String(value)).toEqual({ fields: ["value"] });
    expect(await bad({ validUntil: "2026-12-18" })).toEqual({ fields: ["validUntil"] });
    expect(await bad({ validUntil: "2026-13-01" })).toEqual({ fields: ["validUntil"] });
    expect(await bad({ categoryId: "c_x" })).toEqual({ fields: ["categoryId"] });
    expect(await bad({ code: "<b>" })).toEqual({ fields: ["code"] });
    expect((await olena("POST", "/admin/promos", { ...PROMO, validUntil: "2026-12-19" })).status).toBe(200);
  });

  it("an expired code can still be edited, its date stays; two codes can't become one", async () => {
    const old = (await list()).find((p) => p.expired);
    const { id, expired: _1, used: _2, ordersTotal: _3, ...form } = old;
    expect((await olena("PUT", `/admin/promos/${id}`, { ...form, active: false })).status).toBe(200);
    expect((await list()).find((p) => p.id === id)).toMatchObject({ active: false, validUntil: old.validUntil });
    expect((await olena("PUT", `/admin/promos/${id}`, { ...form, code: "WELCOME10" })).body.error.details.reason).toBe("taken");
  });

  it("shows the uses and the sum of orders; a used code can't be deleted, an unused one can", async () => {
    await olena("PUT", "/cart/items/v_calm_150", { qty: 2 });
    await olena("PUT", "/cart/promo", { code: "WELCOME10" });
    const { body: quote } = await olena("POST", "/checkout/quote", { delivery: "pickup" });
    const { body } = await olena("POST", "/checkout", { contact: { name: "Олена", phone: "+380671234567" }, delivery: { type: "pickup" }, payment: "cod", comment: null, quoteHash: quote.hash, seen: quote.cart.items.map((i: any) => ({ variantId: i.variantId, price: i.price })) });
    const total = body.order.total;
    const used = (await list()).find((p) => p.code === "WELCOME10");
    expect(used).toMatchObject({ used: 1, ordersTotal: total });
    expect((await olena("DELETE", `/admin/promos/${used.id}`)).status).toBe(422);
    const { id } = (await olena("POST", "/admin/promos", PROMO)).body;
    // The counter has moved to D1 with the section.
    expect((await list()).find((p) => p.code === "WELCOME10").used).toBe(1);
    expect((await olena("DELETE", `/admin/promos/${id}`)).status).toBe(200);
    expect((await list()).some((p) => p.id === id)).toBe(false);
  });
});

describe("A-10: banners", () => {
  beforeEach(owner);
  const shown = async () => (await olena("GET", "/shop")).body.banners as any[];

  it("add, edit, order, delete; the first screen follows", async () => {
    const before = await shown();
    const { id } = (await olena("POST", "/admin/banners", { image: "", titleUk: "Новий", titleEn: "", link: "/product/p_calm" })).body;
    const ids = [id, ...before.map((b) => b.id)];
    expect((await olena("PUT", "/admin/banners/order", { ids })).status).toBe(200);
    expect((await shown()).map((b) => b.id)).toEqual(ids);
    const first = before[0];
    expect((await olena("PUT", `/admin/banners/${first.id}`, { image: first.image, titleUk: "Інший", titleEn: "Other", link: "/catalog" })).status).toBe(200);
    expect((await shown())[1]).toMatchObject({ titleUk: "Інший", image: first.image, link: "/catalog" });
    expect((await olena("DELETE", `/admin/banners/${id}`)).status).toBe(200);
    expect(await shown()).toHaveLength(before.length);
  });

  it("opens only screens of the shop, shows only its own photos", async () => {
    const save = async (over: object) => (await olena("POST", "/admin/banners", { image: "", titleUk: "Х", titleEn: "", link: "/", ...over })).status;
    for (const link of ["https://evil.example", "//evil.example", "/admin", "/product/p_nope", "/catalog/c_nope", "javascript:alert(1)", "/product/"]) expect(await save({ link }), link).toBe(422);
    for (const image of ["https://evil.example/a.png", "tg:nope", "/media/other"]) expect(await save({ image }), image).toBe(422);
    expect(await save({ link: "/mia" })).toBe(200);
  });
});

const NEWS: BroadcastForm = { audience: "all", textUk: "Знижки <до> 20% & подарунки", textEn: "", image: null, button: { to: "/catalog/c_sets", labelUk: "Дивитись набори", labelEn: "See the sets" } };

describe("A-07: broadcasts", () => {
  /** A real shop with buyers 201, 202…; `opted` — how many of them agreed to the news. */
  async function shop(n: number, opted = n) {
    api.env.MODE = "production";
    const tenant = await productionShop(api.t.db, [OLENA.id]);
    await olena("GET", "/me");
    for (let i = 0; i < n; i++) {
      const tgId = 201 + i;
      api.t.sqlite.prepare("insert into users (tg_id, first_name, lang, onboarded, bot_blocked, created_at, last_seen_at) values (?, 'U', ?, 1, 0, 1, 1)").run(tgId, i % 2 ? "en" : "uk");
      const c = await ensureCustomer(api.t.db, tenant.id, { tgId, firstName: "U" }, NOW);
      if (i < opted) await setCustomer(api.t.db, tenant.id, c.id, { newsOptIn: true });
    }
    return tenant;
  }
  const people = async () => (await olena("GET", "/admin/broadcasts")).body.people;

  it("BC-01: audiences are counted right", async () => {
    const tenant = await shop(5, 4);
    const id = (tgId: number) => one<{ id: string }>(`select id from customers where tg_id = ${tgId}`).id;
    const buyer = api.as({ id: 201, first_name: "U", language_code: "uk" });
    await buyer("PUT", "/cart/items/v_calm_150", { qty: 1 });
    const order = (customer: string, status: string) =>
      api.t.sqlite.exec(`insert into orders (id, tenant_id, no, customer_id, status, payment_method, items_total, discount, total, contact_name, phone, delivery, created_at, updated_at, version)
        values ('o${Math.random()}', '${tenant.id}', ${Math.floor(Math.random() * 1e6)}, '${customer}', '${status}', 'cod', 1, 0, 1, 'U', '1', '{}', 1, 1, 1)`);
    order(id(202), "completed");
    order(id(202), "new");
    order(id(203), "cancelled");
    expect(await people()).toEqual({ all: 4, bought: 1, not_bought: 3, has_cart: 1 });
    api.t.sqlite.exec("update users set bot_blocked = 1 where tg_id = 201");
    expect(await people()).toEqual({ all: 3, bought: 1, not_bought: 2, has_cart: 0 });
  });

  it("BC-01: 25 people a run, then on from the cursor; everybody once; the report", async () => {
    await shop(60);
    const { status } = await olena("POST", "/admin/broadcasts", NEWS);
    expect(status).toBe(200);
    expect(sent()).toHaveLength(BATCH);
    await runScheduled(api.env, NOW + 30_000);
    expect(sent()).toHaveLength(BATCH);
    for (const minute of [1, 2, 3]) await runScheduled(api.env, NOW + minute * 60_000);
    expect(sent()).toHaveLength(60);
    expect(new Set(sent().map((c) => c.body.chat_id)).size).toBe(60);
    expect((await olena("GET", "/admin/broadcasts")).body.broadcasts[0]).toMatchObject({ status: "done", total: 60, sent: 60, failed: 0 });
    // Nothing more to do: later runs are one cheap query.
    const counter = { n: 0 };
    await runScheduled(api.env, NOW + 10 * 60_000, counter);
    expect(counter.n).toBe(1);
  });

  it("a run never makes more than 50 subrequests, also when everybody has blocked the bot", async () => {
    await shop(BATCH);
    const tenantId = one("select id from tenants").id;
    api.t.sqlite.exec(`insert into broadcasts (id, tenant_id, audience, text_uk, text_en, status, total, created_by, created_at, image) values ('b', '${tenantId}', 'all', 'x', '', 'sending', 25, 101, 1, 'tg:x');
      insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at) values ('j', '${tenantId}', 'broadcast', 'b', 1, 'pending', 0, 1)`);
    tg.fail = { code: 403, description: "Forbidden: bot was blocked by the user" };
    for (let i = 1; i < 6; i++) {
      const counter = { n: 0 };
      await runScheduled(api.env, NOW + i * 60_000, counter);
      expect(counter.n).toBeLessThanOrEqual(50);
    }
    expect(one("select status, sent, failed from broadcasts")).toEqual({ status: "done", sent: 0, failed: 25 });
    expect(one("select count(*) n from users where bot_blocked = 1")).toEqual({ n: 25 });
  });

  it("Telegram asks to wait: the same people later, nobody twice", async () => {
    await shop(3);
    tg.fail = { code: 429, description: "Too Many Requests", retryAfter: 90 } as never;
    await olena("POST", "/admin/broadcasts", NEWS);
    expect(one("select status, sent, failed, cursor from broadcasts")).toEqual({ status: "sending", sent: 0, failed: 0, cursor: null });
    tg.fail = null;
    tg.calls.length = 0;
    await runScheduled(api.env, NOW + 60_000);
    expect(sent()).toHaveLength(0);
    await runScheduled(api.env, NOW + 91_000);
    expect(sent()).toHaveLength(3);
    expect(one("select status, sent from broadcasts")).toEqual({ status: "done", sent: 3 });
  });

  it("two runs at once write to everybody once", async () => {
    await shop(10);
    const tenantId = one("select id from tenants").id;
    api.t.sqlite.exec(`insert into broadcasts (id, tenant_id, audience, text_uk, text_en, status, total, created_by, created_at) values ('b', '${tenantId}', 'all', 'x', '', 'sending', 10, 101, 1);
      insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at) values ('j', '${tenantId}', 'broadcast', 'b', 1, 'pending', 0, 1)`);
    const run = () => {
      const counter = { n: 0 };
      return sendBroadcasts(api.env, getDb(countingD1(api.env.DB, counter)), NOW, counter);
    };
    await Promise.all([run(), run()]);
    expect(sent()).toHaveLength(10);
  });

  it("BC-02: the second one within a day → BROADCAST_TOO_SOON with the moment", async () => {
    await shop(2);
    await olena("POST", "/admin/broadcasts", NEWS);
    at(NOW + 1000);
    expect((await olena("POST", "/admin/broadcasts", NEWS)).body.error).toEqual({ code: "BROADCAST_TOO_SOON", details: { after: NOW + DAY } });
    expect((await olena("GET", "/admin/broadcasts")).body.nextAt).toBe(NOW + DAY);
    at(NOW + DAY);
    expect((await olena("POST", "/admin/broadcasts", NEWS)).status).toBe(200);
  });

  it("BC-03: everybody in their own language; no English → Ukrainian; the text is not HTML", async () => {
    await shop(2);
    await olena("POST", "/admin/broadcasts", { ...NEWS, textEn: "Sale" });
    const text = (id: number) => sent().find((c) => c.body.chat_id === id)!.body;
    expect(text(201).text).toBe("Знижки &lt;до&gt; 20% &amp; подарунки");
    expect(text(202).text).toBe("Sale");
    const buttons = (text(202).reply_markup as any).inline_keyboard;
    expect(buttons[0][0].text).toBe("See the sets");
    expect(buttons[0][0].web_app.url).toMatch(/\/\?b=[\w-]{36}#\/catalog\/c_sets$/);
    expect(buttons[1][0]).toEqual({ text: "Unsubscribe", callback_data: "news:off" });
    expect(newsMessage(api.env, { ...NEWS, id: "x" }, "en").text).toContain("Знижки");
  });

  it("BC-04: in the demo it comes only to the visitor", async () => {
    await owner();
    expect((await olena("GET", "/admin/broadcasts")).body).toMatchObject({ demo: true, people: { all: 1, has_cart: 1 } });
    await olena("POST", "/admin/broadcasts", { ...NEWS, audience: "bought" });
    expect(sent().map((c) => c.body.chat_id)).toEqual([OLENA.id]);
    expect((await olena("GET", "/admin/broadcasts")).body.broadcasts[0]).toMatchObject({ status: "done", sent: 1, total: 1 });
  });

  it("a test to oneself, as often as needed, is not a broadcast", async () => {
    await owner();
    for (let i = 0; i < 2; i++) expect((await olena("POST", "/admin/broadcasts/preview", NEWS)).body).toEqual({ sent: true });
    expect(sent()).toHaveLength(2);
    expect((await olena("GET", "/admin/broadcasts")).body).toMatchObject({ broadcasts: [], nextAt: null });
    tg.fail = { code: 403, description: "blocked" };
    expect((await olena("POST", "/admin/broadcasts/preview", NEWS)).body).toEqual({ sent: false });
  });

  it("nobody to write to, a wrong link, an empty text → 422", async () => {
    await shop(1, 0);
    for (const over of [{}, { textUk: " " }, { button: { ...NEWS.button!, to: "/product/p_x" } }, { image: "https://x.example/a.jpg" }]) expect((await olena("POST", "/admin/broadcasts", { ...NEWS, ...over })).status).toBe(422);
    expect(sent()).toHaveLength(0);
  });

  it("«Відписатися»: no more news; «Підписатися знову» brings them back; clicks are counted", async () => {
    await shop(1);
    const press = (data: string) =>
      app.request("/bot/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 1, callback_query: { id: "1", chat_instance: "1", from: { id: 201, first_name: "U", is_bot: false }, data, message: { message_id: 5, date: 1, chat: { id: 201, type: "private" }, text: "x" } } }) }, api.env);
    await press("news:off");
    expect((await people()).all).toBe(0);
    expect(sent().at(-1)!.body.text).toContain("новин більше не буде");
    await press("news:on");
    expect((await people()).all).toBe(1);
    await olena("POST", "/admin/broadcasts", NEWS);
    const id = one("select id from broadcasts").id;
    await api.as({ id: 201, first_name: "U" })("POST", `/broadcasts/${id}/click`);
    expect((await olena("GET", "/admin/broadcasts")).body.broadcasts[0].clicks).toBe(1);
  });
});

describe("A-08: statistics", () => {
  const order = (id: string, over: object = {}) => ({ id, status: "new" as const, paymentMethod: "cod" as const, total: 10_000, createdAt: NOW, ...over });
  const item = (orderId: string, productId: string, qty: number, price: number) => ({ orderId, productId, nameUk: productId, nameEn: productId, qty, price });
  const dayOf = (ms: number) => localDate(ms, TZ);

  it("counts by hand: days, share of cards, the best products, Mia", () => {
    const s = shopStats(
      {
        orders: [order("a", { createdAt: NOW - DAY }), order("b", { paymentMethod: "online", total: 25_050 }), order("c", { status: "completed" }), order("d", { status: "cancelled", total: 99_900 }), order("e", { status: "pending_payment" })],
        items: [item("a", "x", 1, 10_000), item("b", "y", 2, 12_525), item("c", "x", 1, 10_000), item("d", "z", 9, 11_100)],
        dialogs: { total: 3, handedOver: 1 },
      },
      ["2026-12-17", "2026-12-18", "2026-12-19"],
      dayOf,
    );
    expect(s).toEqual({
      orders: 3, revenue: 45_050, average: 15_000, online: 33,
      days: [{ date: "2026-12-17", revenue: 0, orders: 0 }, { date: "2026-12-18", revenue: 10_000, orders: 1 }, { date: "2026-12-19", revenue: 35_050, orders: 2 }],
      top: [{ productId: "y", nameUk: "y", nameEn: "y", qty: 2, revenue: 25_050 }, { productId: "x", nameUk: "x", nameEn: "x", qty: 2, revenue: 20_000 }],
      mia: { dialogs: 3, handed: 33 },
    });
  });

  it("an empty shop has zeros and not NaN", () => {
    expect(shopStats({ orders: [], items: [], dialogs: { total: 0, handedOver: 0 } }, ["2026-12-19"], dayOf)).toMatchObject({ average: 0, online: 0, top: [], mia: { handed: 0 } });
  });

  it("the periods have 1, 7 and 30 days and end today; a real order is in all of them", async () => {
    await owner();
    const stats = async (period: string) => (await olena("GET", `/admin/stats?period=${period}`)).body;
    const before = { today: await stats("today"), "7d": await stats("7d"), "30d": await stats("30d") };
    await olena("PUT", "/cart/items/v_calm_150", { qty: 2 });
    const { body: q } = await olena("POST", "/checkout/quote", { delivery: "pickup" });
    await olena("POST", "/checkout", { contact: { name: "Олена", phone: "+380671234567" }, delivery: { type: "pickup" }, payment: "cod", comment: null, quoteHash: q.hash, seen: q.cart.items.map((i: any) => ({ variantId: i.variantId, price: i.price })) });
    for (const [period, n] of [["today", 1], ["7d", 7], ["30d", 30]] as const) {
      const body = await stats(period);
      expect(body.days).toHaveLength(n);
      const last = before[period].days.at(-1);
      expect(body.days.at(-1)).toEqual({ date: "2026-12-19", orders: last.orders + 1, revenue: last.revenue + q.cart.totals.total });
      expect(body.orders).toBe(before[period].orders + 1);
    }
    expect((await olena("GET", "/admin/stats?period=year")).status).toBe(422);
  });

  it("a manager sees no money and changes no rules", async () => {
    await olena("POST", "/demo/view", { view: "manager" });
    for (const path of ["stats", "promos", "banners", "broadcasts"]) expect((await olena("GET", `/admin/${path}`)).body.error.code, path).toBe("OWNER_ONLY");
  });
});
