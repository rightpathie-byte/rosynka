// Stage 11: the demo — made-up history, the reset, the removal, what one visitor costs.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src";
import { clock } from "../src/core/clock";
import { MINUTE_MS } from "../src/core/time";
import { deleteSandbox, resetSandbox, wipeSql } from "../src/db/repos/demo";
import { runScheduled } from "../src/scheduler";
import { generateDemoOrders, steps } from "../src/shop/demo/synthetic";
import { sql } from "drizzle-orm";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { IHOR, OLENA, testApi, type Call, type TestApi } from "./helpers/api";
import { WEBHOOK_SECRET } from "./helpers/env";
import { fakeAi, final } from "./helpers/fakeAi";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { NOW, preset, productionShop, TZ } from "./helpers/shop";

const DAY = 24 * 3_600_000;
/** 04:00 in Kyiv on 20 December. */
const NEXT = Date.UTC(2026, 11, 20, 2);
const PROMOS = preset().promos.map((p) => p.id);
const realNow = clock.now;
let tg: FakeTelegram;
let api: TestApi;
let olena: Call;
beforeAll(async () => void (tg = await startFakeTelegram()));
afterAll(() => tg.close());
beforeEach(() => {
  tg.calls.length = 0;
  tg.fail = null;
  api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, CONTACT_TELEGRAM: "@some_developer" });
  olena = api.as(OLENA);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  clock.now = realNow;
  vi.restoreAllMocks();
});
const at = (ms: number) => (clock.now = () => ms);
const all = (q: string) => api.t.sqlite.prepare(q).all() as any[];
const count = (table: string) => all(`select count(*) n from ${table}`)[0].n as number;
const as = (view: string) => olena("POST", "/demo/view", { view });

async function buyOne(call: Call = olena, variant = "v_calm_150"): Promise<string> {
  await call("PUT", `/cart/items/${variant}`, { qty: 1 });
  const { body: q } = await call("POST", "/checkout/quote", { delivery: "pickup" });
  const r = await call("POST", "/checkout", { contact: { name: "Олена Коваль", phone: "+380671234567" }, delivery: { type: "pickup" }, payment: "cod", comment: null, quoteHash: q.hash, seen: q.cart.items.map((i: any) => ({ variantId: i.variantId, price: i.price })) });
  expect(r.status).toBe(200);
  return r.body.order.id as string;
}

describe("DM-04: made-up orders", () => {
  const make = (seed = 7, day = "2026-12-19") => generateDemoOrders(preset(), "t1", seed, day, TZ);

  it("the same seed and day give the same orders, another seed gives others", () => {
    expect(make()).toEqual(make());
    expect(make(8).map((o) => o.total)).not.toEqual(make().map((o) => o.total));
  });

  it("40+ orders in 30 days for nearly any seed, in different states, with right sums and nobody's phone", () => {
    const sizes = Array.from({ length: 60 }, (_, i) => make(i * 7919 + 1).length);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(35);
    expect(sizes.reduce((a, b) => a + b, 0) / sizes.length).toBeGreaterThan(42);
    const orders = make();
    expect(new Set(orders.map((o) => o.status)).size).toBeGreaterThanOrEqual(4);
    expect(orders.filter((o) => o.status === "new")).toHaveLength(2);
    expect(new Set(orders.map((o) => o.no)).size).toBe(orders.length);
    expect(Math.max(...orders.map((o) => o.no))).toBe(1000);
    for (const o of orders) {
      expect(o.itemsTotal).toBe(o.items.reduce((s, i) => s + i.price * i.qty, 0));
      expect(o.total).toBe(o.itemsTotal - o.discount);
      expect(o.phone).toBe("");
      expect(o.createdAt).toBeLessThan(NOW);
      expect(steps(o).at(-1)!.status).toBe(o.status);
    }
    expect([...orders].sort((a, b) => b.createdAt - a.createdAt).map((o) => o.id)).toEqual(orders.map((o) => o.id));
  });

  it("the admin part shows them page by page together with the visitor's own", async () => {
    const own = await buyOne();
    await as("owner");
    const ids: string[] = [];
    let cursor: string | null = "";
    for (let i = 0; cursor !== null && i < 9; i++) {
      const page: any = (await olena("GET", `/admin/orders${cursor ? `?cursor=${cursor}` : ""}`)).body;
      ids.push(...page.orders.map((o: any) => o.id));
      cursor = page.next;
    }
    expect(ids[0]).toBe(own);
    expect(new Set(ids).size).toBe(ids.length);
    const seed = all("select seed from tenants")[0].seed;
    expect(ids).toHaveLength(1 + make(seed).length);
    expect((await olena("GET", "/admin/stats?period=30d")).body.orders).toBeGreaterThan(20);
  });

  it("OR-07: a step of a made-up order writes only its own row, follows the rules and tells nobody", async () => {
    await as("owner");
    const [row] = (await olena("GET", "/admin/orders?status=new")).body.orders;
    const move = (body: object) => olena("POST", `/admin/orders/${row.id}/status`, body);
    expect((await move({ to: "completed", version: 1 })).status).toBeGreaterThanOrEqual(400);
    tg.calls.length = 0;
    const done = (await move({ to: "confirmed", version: 1 })).body.order;
    expect(done).toMatchObject({ status: "confirmed", version: 2, phone: "" });
    expect(done.events).toEqual([expect.objectContaining({ status: "new", by: null }), expect.objectContaining({ status: "confirmed", by: "Олена" })]);
    // Decided on an old picture of the order.
    expect((await move({ to: "cancelled", reason: "request", version: 1 })).body.error.code).toBe("VERSION_CONFLICT");
    const shipped = await move({ to: "shipped", version: 2, ttn: "20450123456789" });
    expect(shipped.body.order.status).toBe("shipped");
    expect((await move({ to: "completed", version: 3 })).body.order).toMatchObject({ status: "completed", version: 4 });
    expect((await olena("GET", `/admin/orders/${row.id}`)).body.order.events.map((e: any) => e.status)).toEqual(["new", "confirmed", "shipped", "completed"]);
    expect([count("demo_overrides"), count("orders"), tg.calls.length]).toEqual([1, 0, 0]);
    expect((await olena("GET", "/admin/home")).body.waiting.orders).toBe(1);
  });

  it("a buyer, another visitor's shop and a real shop never see them", async () => {
    await as("owner");
    const [row] = (await olena("GET", "/admin/orders?status=new")).body.orders;
    expect((await olena("GET", `/orders/${row.id}`)).status).toBe(404);
    expect((await olena("GET", "/orders")).body.orders).toEqual([]);
    const real = testApi({ MODE: "production" });
    await productionShop(real.t.db, [OLENA.id]);
    expect((await real.as(OLENA)("GET", "/admin/orders")).body.orders).toEqual([]);
    expect((await real.as(OLENA)("GET", `/admin/orders/${row.id}`)).status).toBe(404);
    expect((await real.as(OLENA)("GET", "/admin/dialogs?tab=all")).body.dialogs).toEqual([]);
    expect((await real.as(OLENA)("GET", "/admin/dialogs/unknown")).body.questions).toEqual([]);
  });

  it("sample chats open with cards and take no answer; an answered sample question leaves the list", async () => {
    await as("owner");
    const { dialogs } = (await olena("GET", "/admin/dialogs?tab=all")).body;
    expect(dialogs).toHaveLength(3);
    const { dialog } = (await olena("GET", `/admin/dialogs/${dialogs[0].id}`)).body;
    expect(dialog).toMatchObject({ example: true, status: "ai" });
    expect(dialog.products.length).toBeGreaterThan(0);
    expect((await olena("POST", `/admin/dialogs/${dialogs[0].id}/reply`, { text: "Привіт" })).status).toBe(404);
    expect((await olena("GET", "/admin/dialogs?tab=handover")).body.dialogs).toEqual([]);
    const { questions } = (await olena("GET", "/admin/dialogs/unknown")).body;
    expect(questions).toHaveLength(2);
    await olena("POST", "/admin/kb", { section: "about", titleUk: "Волосся", titleEn: "", bodyUk: "Поки що ні.", bodyEn: "", visible: true, answers: questions[0].key });
    expect((await olena("GET", "/admin/dialogs/unknown")).body.questions).toHaveLength(1);
  });
});

/** A bit of everything a visitor can leave behind. */
async function useEverything(): Promise<void> {
  const ai = fakeAi(final("Візьміть Calm.", { products: ["p_calm"] }), final("Не знаю.", { status: "unknown" }));
  api.env.AI = ai.binding;
  await buyOne();
  await olena("PUT", "/cart/items/v_calm_150", { qty: 1 });
  await olena("PUT", "/favorites/p_calm");
  await olena("POST", "/ai/chat", { text: "Що взяти для вмивання?" });
  await olena("POST", "/ai/chat", { text: "Чи є подарункові сертифікати?" });
  await olena("POST", "/ai/handover", {});
  await as("owner");
  const [row] = (await olena("GET", "/admin/orders?status=new")).body.orders.filter((o: any) => o.id.startsWith("syn_"));
  await olena("POST", `/admin/orders/${row.id}/status`, { to: "confirmed", version: 1 });
  await olena("PUT", "/admin/settings", { name: "Моя крамниця" });
  await olena("POST", "/admin/kb", { section: "about", titleUk: "Нове", titleEn: "", bodyUk: "Текст.", bodyEn: "", visible: true });
  await olena("POST", "/admin/broadcasts", { audience: "all", textUk: "Новини", textEn: "", image: null, button: null });
}
const KEPT = ["tenants", "users", "memberships", "customers", "ai_usage"];
const tables = () => all("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '%migrations%'").map((t) => t.name as string);
/** What is left in the tables of visitors. */
const left = () => tables().filter((t) => ![...KEPT, "ai_cache", "daily_stats"].includes(t) && count(t) > 0);

describe("DM-03: the reset", () => {
  it("the first visit of a new demo day: everything is gone, the person and their contact stay", async () => {
    await useEverything();
    expect(left().length).toBeGreaterThan(10);
    const used = count("ai_usage");
    at(NEXT - MINUTE_MS);
    expect((await olena("GET", "/me")).body.me).toMatchObject({ demoDay: "2026-12-19", shopName: "Моя крамниця" });
    at(NEXT);
    const answers = await Promise.all([olena("GET", "/me"), olena("GET", "/cart"), olena("GET", "/shop")]);
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200]);
    expect(answers[0]!.body.me).toMatchObject({ demoDay: "2026-12-20", shopName: "Rosynka", demoView: "buyer", cartCount: 0, lang: "uk", firstName: "Олена" });
    expect(left()).toEqual([]);
    expect(all("select materialized, demo_changes from tenants")).toEqual([{ materialized: 0, demo_changes: 0 }]);
    expect(all("select name, phone, last_delivery from customers")).toEqual([{ name: "Олена Коваль", phone: "+380671234567", last_delivery: null }]);
    expect(count("ai_usage")).toBe(used);
    // Once a day: what is made after it stays.
    await buyOne();
    await olena("GET", "/me");
    expect(count("orders")).toBe(1);
  });

  it("the button: the same at once, only in the demo, and it costs as ten changes", async () => {
    await useEverything();
    const before = all("select demo_changes n from tenants")[0].n;
    const r = await olena("POST", "/demo/reset");
    expect(r.body.me).toMatchObject({ shopName: "Rosynka", role: "owner", cartCount: 0 });
    expect(left()).toEqual([]);
    expect(all("select demo_changes n from tenants")[0].n).toBe(before + 10);
    const real = testApi({ MODE: "production" });
    await productionShop(real.t.db, [OLENA.id]);
    for (const path of ["/demo/reset", "/demo/cart-reminder", "/demo/view"]) expect((await real.as(OLENA)("POST", path, { view: "owner" })).status, path).toBe(404);
  });

  it("another visitor's shop is not touched", async () => {
    const ihor = api.as(IHOR);
    await buyOne(ihor);
    await useEverything();
    await olena("POST", "/demo/reset");
    expect(count("orders")).toBe(1);
    expect((await ihor("GET", "/orders")).body.orders).toHaveLength(1);
  });

  it("finds its rows through indexes: a reset reads no table from end to end", () => {
    const dialect = new SQLiteSyncDialect();
    for (const s of wipeSql("t1", PROMOS, sql`exists (select 1 from tenants where id = 't1')`)) {
      const { sql: text, params } = dialect.sqlToQuery(s);
      const plan = (api.t.sqlite.prepare(`explain query plan ${text}`).all(...(params as string[])) as { detail: string }[]).map((r) => r.detail);
      // json_each is our own short list; CONSTANT ROW and subquery steps are not tables.
      expect(plan.filter((d) => /^SCAN (?!json_each|CONSTANT|\()/.test(d) && !/USING (COVERING )?INDEX/.test(d)), text).toEqual([]);
    }
  });
});

describe("DM-09: the removal", () => {
  it("after 3 idle days, from 04:00 to 07:00, three a minute, with the name and the phone", async () => {
    await useEverything();
    for (let i = 0; i < 4; i++) await api.as({ id: 500 + i, first_name: `V${i}`, language_code: "uk" })("GET", "/me");
    await runScheduled(api.env, NEXT + 2 * DAY);
    expect(count("tenants")).toBe(5);
    const night = NEXT + 3 * DAY;
    await runScheduled(api.env, night - MINUTE_MS);
    expect(count("tenants")).toBe(5);
    await runScheduled(api.env, night);
    expect(count("tenants")).toBe(2);
    await runScheduled(api.env, night + MINUTE_MS);
    for (const t of ["tenants", "users", "memberships", "customers", "ai_usage"]) expect(count(t), t).toBe(0);
    expect(left()).toEqual([]);
  });

  it("nobody who has come back meanwhile", async () => {
    await buyOne();
    const [{ id }] = all("select id from tenants");
    await deleteSandbox(api.t.db, id, OLENA.id, PROMOS, NOW);
    expect([count("tenants"), count("users"), count("orders")]).toEqual([1, 1, 1]);
  });

  it("a real shop is never removed or reset", async () => {
    const real = testApi({ MODE: "production" });
    const shop = await productionShop(real.t.db, [OLENA.id]);
    await deleteSandbox(real.t.db, shop.id, null, PROMOS, NOW + 100 * DAY);
    await resetSandbox(real.t.db, shop.id, { day: "2030-01-01", name: "X", settings: "{}", sheetsId: null, promoIds: PROMOS }, false);
    expect((real.t.sqlite.prepare("select count(*) n from products").get() as any).n).toBe(29);
    expect((real.t.sqlite.prepare("select name from tenants").get() as any).name).toBe("Shop");
  });
});

describe("demo buttons", () => {
  it("F-D3: the cart reminder comes at once, or says why not", async () => {
    expect((await olena("POST", "/demo/cart-reminder")).body).toEqual({ result: "empty" });
    await olena("PUT", "/cart/items/v_calm_150", { qty: 1 });
    expect((await olena("POST", "/demo/cart-reminder")).body).toEqual({ result: "sent" });
    expect(String(tg.calls.at(-1)!.body.text)).toContain("Ваш кошик чекає");
    tg.fail = { code: 403, description: "Forbidden: bot was blocked by the user" };
    expect((await olena("POST", "/demo/cart-reminder")).body).toEqual({ result: "failed" });
  });

  it("MSG-DEV: the developer's contact in the bot, in the demo only", async () => {
    const say = (body: object, env = api.env) =>
      app.request("/bot/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 1, ...body }) }, env);
    const from = { ...OLENA, is_bot: false };
    const chat = { id: OLENA.id, type: "private" };
    await say({ message: { message_id: 1, date: 1, chat, from, text: "/start", entities: [{ type: "bot_command", offset: 0, length: 6 }] } });
    expect(JSON.stringify(tg.calls.at(-1)!.body)).toContain("dev:contact");
    await say({ callback_query: { id: "1", from, chat_instance: "1", data: "dev:contact", message: { message_id: 5, date: 1, chat, text: "x" } } });
    expect(JSON.stringify(tg.calls.at(-1)!.body)).toContain("https://t.me/some_developer");
  });
});

describe("DM-06: what one visitor writes", () => {
  it("a full visit: entry, cart, 2 orders, 5 questions, 10 admin steps, the reset", async () => {
    const ai = fakeAi(...Array.from({ length: 5 }, () => final("Візьміть Calm.", { products: ["p_calm"] })));
    api.env.AI = ai.binding;
    const spent: Record<string, number> = {};
    const step = async (name: string, run: () => Promise<unknown>) => {
      api.t.resetWritten();
      await run();
      spent[name] = api.t.written.total;
    };
    const say = (i: number) => olena("POST", "/ai/chat", { text: `Питання ${i} про догляд за шкірою?` });
    await step("entry", () => olena("GET", "/me"));
    let ids: string[] = [];
    await step("two orders", async () => void (ids = [await buyOne(), await buyOne(olena, "v_barrier_50")]));
    await step("five questions", async () => {
      for (let i = 0; i < 5; i++) expect((await say(i)).status).toBe(200);
    });
    await step("ten admin steps", async () => {
      await as("owner");
      for (const id of ids) for (const [to, version] of [["confirmed", 1], ["shipped", 2], ["completed", 3]] as const) expect((await olena("POST", `/admin/orders/${id}/status`, { to, version })).status).toBe(200);
      await olena("PUT", "/admin/settings", { freeDeliveryFrom: 100_000 });
      await olena("PUT", "/admin/stock/v_calm_150", { stock: 30, was: 30 });
      await as("buyer");
    });
    await step("reset", async () => (at(NEXT), olena("GET", "/me")));
    const total = Object.values(spent).reduce((a, b) => a + b, 0);
    console.info("DM-06", spent, total);
    // 100 000 rows a day: with this and the limit of new sandboxes a full day fits.
    expect(total).toBeLessThan(500);
  });
});
