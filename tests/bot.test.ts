import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../src";
import { botCommands } from "../src/bot/commands";
import { startText } from "../src/bot/handlers/start";
import { tellAbout } from "../src/bot/notify";
import { clock } from "../src/core/clock";
import { langFromTelegram, t } from "../src/core/i18n";
import type { Env } from "../src/env";
import { createTestDb, type TestDb } from "./helpers/d1";
import { buy, NOW, productionShop, visit } from "./helpers/shop";
import { setCartItem } from "../src/db/repos/carts";
import { rawBatch } from "../src/db/batch";
import { newsSql } from "../src/db/repos/jobs";
import { findCustomer } from "../src/db/repos/customers";
import { testEnv, WEBHOOK_SECRET } from "./helpers/env";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";

let tg: FakeTelegram;
let t1: TestDb;
beforeAll(async () => {
  tg = await startFakeTelegram();
});
afterAll(() => tg.close());
beforeEach(() => {
  vi.restoreAllMocks();
  t1 = createTestDb();
  tg.calls.length = 0;
  tg.failWith = null;
});

const OLYA = { id: 42, first_name: "Оля", language_code: "uk" };
const ANN = { id: 43, first_name: "Ann", language_code: "en" };

function update(from: typeof OLYA, text: string, chatType = "private") {
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat: { id: from.id, type: chatType, first_name: from.first_name },
      from: { is_bot: false, ...from },
      text,
      entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0]!.length }],
    },
  };
}

function send(body: unknown, over: Partial<Env> = {}, secret: string | null = WEBHOOK_SECRET) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret !== null) headers["X-Telegram-Bot-Api-Secret-Token"] = secret;
  return app.request("/bot/webhook", { method: "POST", headers, body: JSON.stringify(body) }, testEnv({ TELEGRAM_API_ROOT: tg.apiRoot, DB: t1.d1 as unknown as D1Database, ...over }));
}

describe("POST /bot/webhook", () => {
  it("AC-09: without the secret, with a wrong one, or with none configured → 401, nothing is sent", async () => {
    expect((await send(update(OLYA, "/start"), {}, null)).status).toBe(401);
    expect((await send(update(OLYA, "/start"), {}, "wrong")).status).toBe(401);
    expect((await send(update(OLYA, "/start"), { WEBHOOK_SECRET: "" }, "")).status).toBe(401);
    expect(tg.calls).toEqual([]);
  });

  it("/start in Ukrainian, demo: MSG-START, the demo line and the button that opens the Mini App", async () => {
    expect((await send(update(OLYA, "/start"))).status).toBe(200);
    expect(tg.calls).toHaveLength(1);
    const { method, body } = tg.calls[0]!;
    expect(method).toBe("sendMessage");
    expect(body).toMatchObject({ chat_id: OLYA.id, parse_mode: "HTML", text: startText("uk", "Оля", "Rosynka", "demo") });
    expect(body.text).toContain("демо-магазин");
    expect(body.reply_markup).toEqual({ inline_keyboard: [[{ text: "🛍 Відкрити магазин", web_app: { url: "https://shop.test/" } }], [{ text: "💧 Запитати Мію", callback_data: "ai:hello" }], [{ text: "⚙️ Увійти як адмін (демо)", web_app: { url: "https://shop.test/#/admin" } }]] });
  });

  it("/start in English, production: no demo line", async () => {
    await productionShop(t1.db);
    await send(update(ANN, "/start"), { MODE: "production" });
    expect(tg.calls[0]?.body.text).toBe(t("en", "msg.start.text", { first_name: "Ann", shop_name: "Shop" }));
  });

  it("an unknown /start parameter → MSG-START; groups are ignored", async () => {
    await send(update(OLYA, "/start whatever"));
    expect(tg.calls).toHaveLength(1);
    await send(update(OLYA, "/start", "group"));
    expect(tg.calls).toHaveLength(1);
  });

  it("answers 200 even if Telegram fails (no endless resends)", async () => {
    tg.failWith = "Bad Request: chat not found";
    expect((await send(update(OLYA, "/start"))).status).toBe(200);
    expect(tg.calls).toHaveLength(1);
  });
});

describe("/admin and «✅ Підтвердити»", () => {
  const tap = (from: typeof OLYA, data: string) => ({
    update_id: 2,
    callback_query: { id: "cb", from: { is_bot: false, ...from }, chat_instance: "1", data, message: { message_id: 5, date: 1, chat: { id: from.id, type: "private", first_name: from.first_name }, text: "x" } },
  });
  const bodyOf = (method: string) => tg.calls.filter((c) => c.method === method).map((c) => c.body);

  it("MSG-ADMIN opens the admin part; a stranger in a real shop is refused", async () => {
    await send(update(OLYA, "/admin"));
    expect(bodyOf("sendMessage")[0]).toMatchObject({ text: t("uk", "msg.admin.text"), reply_markup: { inline_keyboard: [[{ text: "⚙️ Увійти як адмін (демо)", web_app: { url: "https://shop.test/#/admin" } }]] } });
    await productionShop(t1.db, [OLYA.id]);
    await send(update(ANN, "/admin"), { MODE: "production" });
    await send(update(OLYA, "/admin"), { MODE: "production" });
    expect(bodyOf("sendMessage").slice(1).map((b) => b.text)).toEqual([t("en", "err.no_access"), t("uk", "adm.enter.text")]);
  });

  it("F-A2: the order is confirmed once, the message says who did it, the buyer is told", async () => {
    vi.spyOn(clock, "now").mockReturnValue(NOW);
    const v = await visit(t1.db, OLYA.id);
    const order = await buy(t1.db, v, "v_calm_150", 1);
    await rawBatch(t1.db, newsSql(v.tenant.id, order.id, { team: "new" }, NOW));
    await tellAbout(testEnv({ TELEGRAM_API_ROOT: tg.apiRoot }), t1.db, { id: order.id, tenantId: v.tenant.id }, NOW);
    const team = bodyOf("sendMessage").find((b) => String(b.text).includes("Нове замовлення"))!;
    expect(team.reply_markup).toMatchObject({ inline_keyboard: [[{ text: "Відкрити", web_app: { url: `https://shop.test/#/admin/orders/${order.id}` } }, { text: "✅ Підтвердити", callback_data: `adm:confirm:${order.id}` }]] });
    tg.calls.length = 0;

    await send(tap(OLYA, `adm:confirm:${order.id}`));
    const [edited] = bodyOf("editMessageText");
    expect(edited!.text).toContain("Підтвердив Оля, 14:00");
    expect((edited!.reply_markup as { inline_keyboard: unknown[][] }).inline_keyboard).toHaveLength(1);
    expect((edited!.reply_markup as { inline_keyboard: unknown[][] }).inline_keyboard[0]).toHaveLength(1);
    expect(bodyOf("sendMessage").map((b) => String(b.text).split("\n")[0])).toEqual(["<b>Замовлення № 1001 підтверджено</b>"]);

    tg.calls.length = 0;
    await send(tap(OLYA, `adm:confirm:${order.id}`));
    expect(bodyOf("answerCallbackQuery")).toMatchObject([{ text: "Замовлення № 1001 вже має статус «Підтверджено».", show_alert: true }]);
    expect(bodyOf("sendMessage")).toEqual([]);
  });

  it("AC-05: only the team of this shop confirms", async () => {
    const order = await buy(t1.db, await visit(t1.db, OLYA.id), "v_calm_150", 1);
    await send(tap(ANN, `adm:confirm:${order.id}`));
    expect(bodyOf("answerCallbackQuery")).toMatchObject([{ text: t("en", "err.no_access") }]);
    expect(t1.sqlite.prepare("select status from orders").get()).toEqual({ status: "new" });
  });
});

describe("commands", () => {
  const texts = () => tg.calls.map((c) => c.body.text);

  it("/shop, /orders, /mia, /help answer with a button to their screen; ?start=orders too", async () => {
    const screens: Record<string, string> = { "/shop": "https://shop.test/", "/orders": "https://shop.test/#/orders", "/help": "https://shop.test/", "/start orders": "https://shop.test/#/orders" };
    for (const [command, url] of Object.entries(screens)) {
      tg.calls.length = 0;
      await send(update(OLYA, command));
      expect(tg.calls, command).toHaveLength(1);
      expect((tg.calls[0]!.body.reply_markup as { inline_keyboard: unknown[][] }).inline_keyboard[0]![0], command).toMatchObject({ web_app: { url } });
    }
    await send(update(OLYA, "/help"));
    expect(texts().at(-1)).toContain("<b>Rosynka</b> у Telegram.");
  });

  it("/lang: the choice stays and every next answer follows it", async () => {
    await send(update(OLYA, "/lang"));
    expect(tg.calls[0]!.body.reply_markup).toEqual({ inline_keyboard: [[{ text: "Українська", callback_data: "lang:uk" }, { text: "English", callback_data: "lang:en" }]] });
    const from = { is_bot: false, ...OLYA };
    await send({ update_id: 2, callback_query: { id: "1", from, chat_instance: "1", data: "lang:en", message: { message_id: 1, date: 1, chat: { id: 42, type: "private", first_name: "Оля" }, text: "x" } } });
    expect(tg.calls.map((c) => c.method).slice(1)).toEqual(["answerCallbackQuery", "editMessageText"]);
    expect(texts().at(-1)).toBe("Done, English it is.");
    await send(update(OLYA, "/shop"));
    expect(texts().at(-1)).toBe("Catalog, cart and checkout are in the app.");
  });

  it("/start again → MSG-START-BACK with the order on its way and the cart", async () => {
    await send(update(OLYA, "/start"));
    await send(update(OLYA, "/start"));
    expect(texts()[1]).toBe("З поверненням, Оля!");
    const v = await visit(t1.db, OLYA.id);
    await buy(t1.db, v, "v_calm_150", 1);
    const customer = (await findCustomer(t1.db, v.tenant.id, OLYA.id))!;
    await setCartItem(t1.db, v.tenant.id, customer.id, "v_calm_150", 2, NOW);
    await send(update(OLYA, "/start"));
    expect(texts()[2]).toBe("З поверненням, Оля!\nЗамовлення № 1001: прийнято.\nУ кошику чекають 2 товари.");
  });
});

describe("other Worker paths", () => {
  it("unknown → 404, the API with an error code", async () => {
    expect((await app.request("/bot/webhook", {}, testEnv())).status).toBe(404);
    const api = await app.request("/api/nothing", {}, testEnv());
    expect([api.status, await api.json()]).toEqual([401, { error: { code: "UNAUTHORIZED" } }]);
  });

  it("/pay/return leads back to the Mini App and takes nothing strange from the address", async () => {
    const page = async (q: string) => (await app.request(`/pay/return${q}`, {}, testEnv())).text();
    expect(await page("?o=abc-1&l=en")).toContain('href="https://t.me/rosynka_bot?startapp=o_abc-1"');
    const odd = await page(`?o=${encodeURIComponent('"><script>')}`);
    expect(odd).toContain('href="https://t.me/rosynka_bot"');
    expect(odd).not.toContain("<script>");
  });
});

describe("pure helpers", () => {
  it("language: uk → Ukrainian, anything else → English", () => {
    expect(["uk", "uk-UA", "en", "pl", undefined].map((c) => langFromTelegram(c))).toEqual(["uk", "uk", "en", "en", "en"]);
  });

  it("the name is escaped in HTML", () => {
    expect(startText("uk", "<b>&", "Аврора", "production")).toContain("&lt;b&gt;&amp;! Це <b>Аврора</b> —");
  });

  it("commands have descriptions in both languages", () => {
    expect(botCommands("uk", "production")).toContainEqual({ command: "start", description: "Почати" });
    expect(botCommands("en", "demo")).toContainEqual({ command: "start", description: "Start" });
  });
});
