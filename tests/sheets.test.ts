// Stage 10: the spreadsheet, the cart reminder, the developer's report.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src";
import { remindText } from "../src/bot/cartRemind";
import { clock } from "../src/core/clock";
import { forgetToken } from "../src/core/sheets/client";
import { MINUTE_MS } from "../src/core/time";
import { moveOrder } from "../src/data/moveOrder";
import { setCartItem } from "../src/db/repos/carts";
import { addErrors } from "../src/db/repos/daily";
import { getOrder } from "../src/db/repos/orders";
import { getTenant } from "../src/db/repos/tenants";
import { runScheduled } from "../src/scheduler";
import { SHEET, sheetRow, spreadsheetId, type SheetOrder } from "../src/shop/sheetRow";
import { OLENA, testApi, type Call, type TestApi } from "./helpers/api";
import { WEBHOOK_SECRET } from "./helpers/env";
import { installFakeSheets, SA_EMAIL, SA_JSON, OWN_TAB, SHEET_TAB, type FakeSheets } from "./helpers/fakeSheets";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { buy, NOW, productionShop, TZ } from "./helpers/shop";

const HOUR = 60 * MINUTE_MS;
const FILE = "sheet_of_the_owner_1234567890abcdef";
const LINK = `https://docs.google.com/spreadsheets/d/${FILE}/edit#gid=0`;
const realNow = clock.now;
let tg: FakeTelegram;
let google: FakeSheets;
beforeAll(async () => void (tg = await startFakeTelegram()));
afterAll(() => tg.close());
beforeEach(() => {
  tg.calls.length = 0;
  tg.fail = null;
  google = installFakeSheets();
  google.files.set(FILE, new Map([["Sheet1", []]]));
  forgetToken();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  google.restore();
  clock.now = realNow;
  vi.restoreAllMocks();
});

const at = (ms: number) => (clock.now = () => ms);
const sent = (to?: number) => tg.calls.filter((c) => c.method === "sendMessage" && (to === undefined || c.body.chat_id === to));
const one = <T = any>(api: TestApi, q: string) => api.t.sqlite.prepare(q).get() as T;
const col = (row: readonly unknown[], title: string) => row[SHEET.columns.findIndex((c) => c.title === title)];
const press = (api: TestApi, data: string) =>
  app.request(
    "/bot/webhook",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET },
      body: JSON.stringify({ update_id: 1, callback_query: { id: "1", from: { ...OLENA, is_bot: false }, chat_instance: "1", data, message: { message_id: 5, date: 1, chat: { id: OLENA.id, type: "private" }, text: "x" } } }),
    },
    api.env,
  );

const ORDER: SheetOrder = {
  id: "o1",
  no: 1024,
  createdAt: NOW,
  status: "shipped",
  customerId: "c1",
  contactName: "Олена Коваль",
  phone: "+380671234567",
  items: [{ nameUk: "Крем Barrier", labelUk: "50 мл", qty: 2 }, { nameUk: "Стік SPF", labelUk: "", qty: 1 }],
  total: 128_050,
  discount: 10_000,
  promoCode: "WINTER15",
  delivery: JSON.stringify({ type: "nova_poshta", city: { name: "Львів" }, warehouse: { name: "Відділення №5" } }),
  ttn: "20450000000000",
  paymentMethod: "online",
  paid: "paid",
  comment: "Подзвоніть",
};

describe("A-09: the spreadsheet", () => {
  it("SH-01: a row has the columns of F-A10 after the hidden id", () => {
    expect(SHEET.columns.slice(1).map((c) => c.title)).toEqual("Номер · Дата · Статус · Покупець · Телефон · Товари · Сума · Знижка · Промокод · Доставка · Місто · Відділення · ТТН · Оплата · Коментар".split(" · "));
    const row = sheetRow(ORDER, TZ, false);
    expect(row).toHaveLength(SHEET.columns.length);
    expect(row[0]).toBe("o1");
    expect(["Номер", "Статус", "Покупець", "Телефон", "Товари", "Сума", "Знижка", "Місто", "Оплата"].map((t) => col(row, t))).toEqual([
      1024, "В дорозі", "Олена Коваль", "+380671234567", "Крем Barrier, 50 мл × 2\nСтік SPF × 1", 1280.5, 100, "Львів", "Карткою, оплачено",
    ]);
    expect(col(sheetRow({ ...ORDER, paid: "refunded" }, TZ, false), "Оплата")).toBe("Гроші повернено");
    expect(col(sheetRow({ ...ORDER, paymentMethod: "cod", paid: "none", delivery: '{"type":"pickup"}' }, TZ, false), "Доставка")).toBe("Самовивіз");
  });

  it("SH-03: nothing a visitor has typed gets into the demo's open spreadsheet", () => {
    const text = sheetRow(ORDER, TZ, true).join("|");
    expect(text).toMatch(/Покупець #\d{4}/);
    for (const secret of ["Олена", "Коваль", "1234567", "Львів", "№5", "Подзвоніть", "WINTER15", "2045"]) expect(text).not.toContain(secret);
  });

  it("reads the id out of a link, and nothing out of other links", () => {
    expect(spreadsheetId(LINK)).toBe(FILE);
    expect(spreadsheetId(`docs.google.com/spreadsheets/u/0/d/${FILE}`)).toBe(FILE);
    for (const bad of ["https://evil.test/spreadsheets/d/" + FILE, "https://docs.google.com/document/d/" + FILE, "привіт", ""]) expect(spreadsheetId(bad)).toBeNull();
  });

  describe("a real shop", () => {
    let api: TestApi;
    let owner: Call;
    let shopId: string;
    beforeEach(async () => {
      api = testApi({ MODE: "production", TELEGRAM_API_ROOT: tg.apiRoot, GOOGLE_SA_KEY: SA_JSON });
      shopId = (await productionShop(api.t.db, [OLENA.id])).id;
      owner = api.as(OLENA);
      at(NOW);
      await owner("GET", "/me");
    });
    const order = async () => {
      const { db } = api.t;
      const tenant = (await getTenant(db, shopId))!;
      const user = one(api, "select * from users");
      return buy(db, { tenant, user: { ...user, tgId: user.tg_id, firstName: user.first_name }, role: "owner", member: "owner", customer: null }, "v_calm_150", 1);
    };
    const move = async (id: string, to: "confirmed" | "shipped", now: number) => {
      const { db } = api.t;
      return moveOrder(db, (await getTenant(db, shopId))!, (await getOrder(db, shopId, id))!, to, { actor: "staff", byTgId: OLENA.id, now, tz: TZ, ttn: to === "shipped" ? "20450000000000" : undefined });
    };
    const rows = () => google.files.get(FILE)!.get(OWN_TAB)!;

    it("without a spreadsheet nothing is queued; connecting one fills it, every status moves the same row", async () => {
      const first = await order();
      await move(first.id, "confirmed", NOW);
      expect(one(api, "select count(*) as n from scheduled_jobs where kind = 'sheets_sync'").n).toBe(0);

      expect((await owner("GET", "/admin/sheets")).body).toEqual({ serviceEmail: SA_EMAIL, url: null, demo: false, late: false, writtenAt: null });
      const done = await owner("PUT", "/admin/sheets", { link: LINK });
      expect(done.body.url).toBe(`https://docs.google.com/spreadsheets/d/${FILE}/edit`);
      await runScheduled(api.env, NOW + MINUTE_MS);
      expect(rows()).toHaveLength(2);
      expect(col(rows()[1]!, "Статус")).toBe("Підтверджено");

      await move(first.id, "shipped", NOW + 2 * MINUTE_MS);
      await runScheduled(api.env, NOW + 2 * MINUTE_MS);
      expect(rows()).toHaveLength(2);
      expect([col(rows()[1]!, "Статус"), col(rows()[1]!, "ТТН")]).toEqual(["В дорозі", "20450000000000"]);
      expect((await owner("GET", "/admin/sheets")).body.writtenAt).toBe(NOW + 2 * MINUTE_MS);

      // An empty minute asks Google nothing.
      google.calls.length = 0;
      await runScheduled(api.env, NOW + 3 * MINUTE_MS);
      expect(google.calls).toEqual([]);
    });

    it("an order that changes while its row is being written is written again", async () => {
      const o = await order();
      await owner("PUT", "/admin/sheets", { link: LINK });
      google.onWrite = async () => {
        google.onWrite = null;
        await move(o.id, "confirmed", NOW + MINUTE_MS);
      };
      await runScheduled(api.env, NOW + MINUTE_MS);
      expect(col(rows()[1]!, "Статус")).toBe("Прийнято");
      await runScheduled(api.env, NOW + 2 * MINUTE_MS);
      expect(col(rows()[1]!, "Статус")).toBe("Підтверджено");
    });

    it("SH-02: Google is down → again after 1, 5, 30, 30 min; after the 5th the owner is warned; orders go on", async () => {
      const o = await order();
      await owner("PUT", "/admin/sheets", { link: LINK });
      google.failWith = 503;
      let now = NOW;
      const waits: number[] = [];
      for (let i = 0; i < 5; i++) {
        expect((await owner("GET", "/admin/home")).body.sheetsLate).toBe(false);
        await runScheduled(api.env, now);
        const next = one(api, "select run_at from scheduled_jobs where kind = 'sheets_sync'").run_at;
        waits.push((next - now) / MINUTE_MS);
        now = next;
      }
      expect(waits).toEqual([1, 5, 30, 30, 60]);
      expect((await owner("GET", "/admin/home")).body.sheetsLate).toBe(true);
      expect((await owner("GET", "/admin/sheets")).body.late).toBe(true);
      expect((await move(o.id, "confirmed", now)).status).toBe("confirmed");

      google.failWith = null;
      await runScheduled(api.env, now);
      expect(col(rows()[1]!, "Статус")).toBe("Підтверджено");
      expect((await owner("GET", "/admin/home")).body.sheetsLate).toBe(false);
    });

    it("a wrong link, no access, no key, disconnecting", async () => {
      expect((await owner("PUT", "/admin/sheets", { link: "https://example.com" })).body.error.code).toBe("VALIDATION");
      expect((await owner("PUT", "/admin/sheets", { link: LINK.replace("owner", "other") })).body.error.code).toBe("SHEETS_NO_ACCESS");
      await order();
      await owner("PUT", "/admin/sheets", { link: LINK });
      expect((await owner("DELETE", "/admin/sheets")).body.url).toBeNull();
      google.calls.length = 0;
      await runScheduled(api.env, NOW + MINUTE_MS);
      expect(google.calls).toEqual([]);
      const plain = testApi({ MODE: "production" });
      await productionShop(plain.t.db, [OLENA.id]);
      expect((await plain.as(OLENA)("PUT", "/admin/sheets", { link: LINK })).body.error.code).toBe("FORBIDDEN");
    });
  });

  it("SH-03: the demo writes to the shared spreadsheet, and nobody can change which one", async () => {
    const api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, GOOGLE_SA_KEY: SA_JSON, DEMO_SHEET_ID: FILE });
    const olena = api.as(OLENA);
    at(NOW);
    await olena("POST", "/demo/view", { view: "owner" });
    expect((await olena("GET", "/admin/sheets")).body).toMatchObject({ demo: true, serviceEmail: null, url: expect.stringContaining(FILE) });
    expect((await olena("PUT", "/admin/sheets", { link: LINK })).status).toBe(403);
    expect((await olena("DELETE", "/admin/sheets")).status).toBe(403);
    const tenant = (await getTenant(api.t.db, one(api, "select id from tenants").id))!;
    const user = one(api, "select * from users");
    const o = await buy(api.t.db, { tenant, user: { ...user, tgId: user.tg_id, firstName: user.first_name }, role: "owner", member: "owner", customer: null }, "v_calm_150", 1);
    await moveOrder(api.t.db, tenant, (await getOrder(api.t.db, tenant.id, o.id))!, "confirmed", { actor: "staff", byTgId: OLENA.id, now: NOW, tz: TZ });
    await runScheduled(api.env, NOW);
    const [, row] = google.files.get(FILE)!.get(SHEET_TAB)!;
    expect(row!.join("|")).not.toContain("Олена");
    expect(row!.join("|")).not.toContain("671234567");
  });
});

describe("F-B8: the cart reminder", () => {
  let api: TestApi;
  let olena: Call;
  beforeEach(async () => {
    api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot });
    olena = api.as(OLENA);
    at(NOW);
    await olena("PUT", "/cart/items/v_calm_150", { qty: 2 });
    tg.calls.length = 0;
  });
  const cron = async (ms: number) => {
    at(ms);
    await runScheduled(api.env, ms);
    return sent().length;
  };

  it("JB-04: exactly one, two hours after the last change", async () => {
    expect(await cron(NOW + 2 * HOUR - MINUTE_MS)).toBe(0);
    expect(await cron(NOW + 2 * HOUR)).toBe(1);
    const { text, reply_markup } = sent()[0]!.body as { text: string; reply_markup: any };
    expect(text).toMatch(/^Ваш кошик чекає 💧\n.+ — разом .+\s₴\./);
    expect(JSON.stringify(reply_markup)).toContain("cart:remind:off");
    expect(await cron(NOW + 2 * HOUR + MINUTE_MS)).toBe(1);
    // A later change of the same cart does not start it again.
    await olena("PUT", "/cart/items/v_calm_150", { qty: 1 });
    expect(await cron(NOW + 5 * HOUR)).toBe(1);
  });

  it("JB-04: not with an order, an empty cart, no consent, the shop's switch off, sold out goods, or a missed hour", async () => {
    const cases: [string, () => unknown][] = [
      ["consent", () => olena("PATCH", "/me", { cartRemindOptIn: false })],
      ["empty", () => api.t.sqlite.exec("delete from cart_items")],
      ["switch", () => api.t.sqlite.exec("update tenants set settings = json_set(settings, '$.cartReminder', json('false'))")],
      ["blocked", () => api.t.sqlite.exec("update users set bot_blocked = 1")],
      ["sold out", () => api.t.sqlite.exec(`insert into stock_overrides (tenant_id, variant_id, stock, reserved) select id, 'v_calm_150', 0, 0 from tenants`)],
      ["late", () => api.t.sqlite.exec(`update carts set updated_at = ${NOW - 2 * HOUR}`)],
    ];
    for (const [name, prepare] of cases) {
      api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot });
      olena = api.as(OLENA);
      at(NOW);
      await olena("PUT", "/cart/items/v_calm_150", { qty: 1 });
      await prepare();
      tg.calls.length = 0;
      expect(await cron(NOW + 2 * HOUR), name).toBe(0);
    }
  });

  it("JB-05: «Більше не нагадувати» stops reminders, not the news about orders", async () => {
    await press(api, "cart:remind:off");
    expect(sent()[0]!.body.text).toContain("більше не нагадуватимемо");
    expect((await olena("GET", "/me")).body.me).toMatchObject({ cartRemindOptIn: false, newsOptIn: false });
    tg.calls.length = 0;
    expect(await cron(NOW + 2 * HOUR)).toBe(0);
  });

  it("three goods and a sum close to free delivery are told about; what is gone is not", () => {
    const line = (nameUk: string, price: number, available = 9) => ({ nameUk, nameEn: nameUk, price, qty: 1, available }) as any;
    const cart = (items: any[], left: number | null) => ({ items, totals: { toFreeDelivery: left } }) as any;
    expect(remindText(cart([line("А", 50_000), line("Б", 40_000), line("В", 30_000), line("Г", 1, 0)], 30_000), "uk")?.replace(/\u00a0/g, " ")).toBe(
      "Ваш кошик чекає 💧\nА, Б та ще 1 — разом 1 200 ₴.\nДо безкоштовної доставки бракує лише 300 ₴.",
    );
    expect(remindText(cart([line("А", 10_000)], 140_000), "en")).not.toContain("free delivery");
    expect(remindText(cart([line("А", 1, 0)], null), "uk")).toBeNull();
  });
});

describe("the developer's report", () => {
  const NINE = Date.UTC(2026, 11, 20, 7);
  it("once a day from 09:00, only to the developer, only numbers", async () => {
    const api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, DEV_TELEGRAM_ID: "5550" });
    at(NOW);
    await api.as(OLENA)("PUT", "/cart/items/v_calm_150", { qty: 1 });
    await addErrors(api.t.db, "2026-12-19", 2);
    await addErrors(api.t.db, "2026-12-19", 1);
    await runScheduled(api.env, NINE - MINUTE_MS);
    expect(sent(5550)).toHaveLength(0);
    tg.fail = { code: 500, description: "down", times: 1 };
    await runScheduled(api.env, NINE);
    await runScheduled(api.env, NINE + MINUTE_MS);
    await runScheduled(api.env, NINE + 2 * MINUTE_MS);
    const reports = sent(5550);
    expect(reports).toHaveLength(2); // refused once, then delivered
    const text = String(reports.at(-1)!.body.text);
    expect(text).toContain("Нових демо-магазинів: 1");
    expect(text).toContain("Помилок у журналі: 3");
    expect(text).not.toContain("Олена");
  });

  it("nobody to send it to → nothing is written", async () => {
    const api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot });
    await api.as(OLENA)("GET", "/me");
    api.t.resetWritten();
    await runScheduled(api.env, NINE);
    expect(api.t.written.total).toBe(0);
  });
});
