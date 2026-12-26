// The owner's part, stage 6B: products, categories, photos, settings, the team.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BADGES, inMask, SHOP_SECTIONS } from "../shared/constants";
import type { AdminProductDto, SaveProduct } from "../shared/types";
import { app } from "../src";
import { clock } from "../src/core/clock";
import { imageType } from "../src/core/media/telegramStore";
import { acceptInvite, createInvite, INVITE_MS } from "../src/data/invite";
import { extraWords } from "../src/data/saveProduct";
import { rawBatch } from "../src/db/batch";
import { mediaOf } from "../src/db/repos/media";
import { moveStockSql } from "../src/db/repos/stock";
import { patchSettingsSql } from "../src/db/repos/tenants";
import { IHOR, OLENA, signInitData, testApi, type Call, type TestApi } from "./helpers/api";
import { WEBHOOK_SECRET } from "./helpers/env";
import { startFakeTelegram, type FakeTelegram } from "./helpers/fakeTelegram";
import { NOW, preset, productionShop, visit } from "./helpers/shop";

const realNow = clock.now;
let tg: FakeTelegram;
let api: TestApi;
let olena: Call;
beforeAll(async () => void (tg = await startFakeTelegram()));
afterAll(() => tg.close());
beforeEach(async () => {
  tg.calls.length = 0;
  tg.files.clear();
  api = testApi({ TELEGRAM_API_ROOT: tg.apiRoot, MEDIA_CHAT_ID: "-100500", LINK_SECRET: "link-secret" });
  olena = api.as(OLENA);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  await olena("POST", "/demo/view", { view: "owner" });
});
afterEach(() => {
  clock.now = realNow;
  vi.restoreAllMocks();
});

const one = <T>(q: string) => api.t.sqlite.prepare(q).get() as T;
const get = async (id: string, call = olena): Promise<AdminProductDto> => (await call("GET", `/admin/products/${id}`)).body.product;
const formOf = ({ id: _, variants, ...p }: AdminProductDto): SaveProduct => ({ ...p, variants: variants.map(({ id, amount, unit, price, oldPrice, stock }) => ({ id, amount, unit, price, oldPrice, stock, was: stock })) });
const card = async (id: string) => (await olena("GET", "/catalog")).body.products.find((p: { id: string }) => p.id === id);

const NEW: SaveProduct = {
  version: null, categoryId: "c_creams", nameUk: "Новий крем", nameEn: "", shortUk: "Легкий крем", shortEn: "", descUk: "Опис", descEn: "", usageUk: "Наносьте", usageEn: "",
  cautionsUk: "", cautionsEn: "", ingredients: [{ name: "Сквалан", name_en: "", role_uk: "пом'якшує", role_en: "" }], skinTypes: 1, concerns: 2, badges: 2, visible: true, images: [],
  variants: [{ id: null, amount: 50, unit: "ml", price: 45_000, oldPrice: 50_000, stock: 7, was: null }],
};

describe("A-02: products", () => {
  it("the list has hidden ones, the lowest price and the stock that can be sold", async () => {
    const { body } = await olena("GET", "/admin/products");
    expect(body.products).toHaveLength(29);
    expect(body.categories.map((c: { products: number }) => c.products).reduce((a: number, b: number) => a + b)).toBe(29);
    expect(body.products.find((p: { id: string }) => p.id === "p_calm")).toMatchObject({ price: 34_000, more: true, stock: 36, visible: true });
    expect(body.uploads).toBe(true);
    // Looking changes nothing.
    expect(one<{ m: number }>("select materialized m from tenants").m).toBe(0);
  });

  it("the first change copies the section once and is visible to buyers at once", async () => {
    const calm = await get("p_calm");
    const form = { ...formOf(calm), nameUk: "Calm оновлений" };
    form.variants[0]!.price = 39_900;
    expect(await olena("PUT", "/admin/products/p_calm", form)).toMatchObject({ status: 200, body: { id: "p_calm" } });
    expect(await card("p_calm")).toMatchObject({ nameUk: "Calm оновлений", variants: [{ price: 39_900, stock: 24, labelUk: "150 мл" }, { price: 49_000 }] });
    expect(one("select materialized m, demo_changes c from tenants")).toEqual({ m: 1, c: 11 });
    // Everything else is as it was: ids, photos, order.
    const after = await get("p_calm");
    expect(after).toEqual({ ...calm, nameUk: "Calm оновлений", version: 2, variants: [{ ...calm.variants[0], price: 39_900 }, calm.variants[1]] });
    expect((await olena("GET", "/admin/products")).body.products).toHaveLength(29);
    expect(one("select demo_changes c from tenants")).toEqual({ c: 11 });
  });

  it("a second save writes few rows (D1's daily allowance)", async () => {
    await olena("PATCH", "/admin/products/p_calm/visible", { visible: false });
    api.t.resetWritten();
    await olena("PUT", "/admin/products/p_calm", { ...formOf(await get("p_calm")), shortUk: "Інше" });
    expect(api.t.written.total).toBeLessThanOrEqual(8);
  });

  it("a new product: found by search, English falls back to Ukrainian for buyers, stays empty for the owner", async () => {
    const { status, body } = await olena("POST", "/admin/products", NEW);
    expect(status).toBe(200);
    expect(await card(body.id)).toMatchObject({ nameEn: "Новий крем", searchText: expect.stringContaining("сквалан"), variants: [{ labelUk: "50 мл", labelEn: "50 ml", stock: 7, oldPrice: 50_000 }] });
    const { product } = (await olena("GET", `/products/${body.id}`)).body;
    expect(product).toMatchObject({ descEn: "Опис", cautionsEn: "", ingredients: [{ name_en: "Сквалан", role_en: "пом'якшує" }], images: [] });
    expect(await get(body.id)).toMatchObject({ nameEn: "", descEn: "", version: 1, ingredients: [{ name_en: "" }] });
    // It can be bought.
    expect((await olena("PUT", `/cart/items/${product.variants[0].id}`, { qty: 2 })).body.cart ?? (await olena("GET", "/cart")).body).toBeTruthy();
    const sorted = (await olena("GET", "/catalog")).body.products.at(-1);
    expect([sorted.id, inMask(BADGES, sorted.badges, "new")]).toEqual([body.id, true]);
  });

  it("variants: one added, one removed, the order kept; «1 набір» keeps its name", async () => {
    const calm = await get("p_calm");
    const form = formOf(calm);
    form.variants = [{ id: null, amount: 30, unit: "ml", price: 10_000, oldPrice: null, stock: 1, was: null }, form.variants[1]!];
    expect((await olena("PUT", "/admin/products/p_calm", form)).status).toBe(200);
    expect((await get("p_calm")).variants.map((v) => [v.labelUk, v.stock])).toEqual([["30 мл", 1], ["250 мл", 12]]);
    const set = preset().products.find((p) => p.variants[0]!.unit === "pcs")!;
    await olena("PUT", `/admin/products/${set.id}`, formOf(await get(set.id)));
    expect((await get(set.id)).variants[0]!.labelUk).toBe("1 набір");
  });

  it("refuses what makes no sense, field by field", async () => {
    const bad = async (over: object) => (await olena("POST", "/admin/products", { ...NEW, ...over })).body.error;
    const v = NEW.variants[0]!;
    expect(await bad({ nameUk: "  " })).toMatchObject({ code: "VALIDATION", details: { fields: ["nameUk"] } });
    expect(await bad({ variants: [{ ...v, price: 0 }] })).toMatchObject({ details: { fields: ["variants.0.price"] } });
    expect(await bad({ variants: [{ ...v, oldPrice: v.price }] })).toMatchObject({ details: { fields: ["variants.0.oldPrice"] } });
    expect(await bad({ variants: [] })).toMatchObject({ details: { fields: ["variants"] } });
    expect(await bad({ categoryId: "c_nope" })).toMatchObject({ details: { fields: ["categoryId"] } });
    expect(await bad({ images: ["/media/rosynka/p_calm-hero"] })).toMatchObject({ details: { fields: ["images"] } });
    expect(await bad({ version: 1 })).toMatchObject({ details: { fields: ["version"] } });
    expect((await olena("PUT", "/admin/products/p_nope", { ...NEW, version: 1 })).status).toBe(404);
    // None of these cost the visitor a copy of the catalog.
    expect(one<{ m: number }>("select materialized m from tenants").m).toBe(0);
  });

  it("saved on another phone meanwhile → VERSION_CONFLICT, the other text stays", async () => {
    const form = formOf(await get("p_calm"));
    await olena("PUT", "/admin/products/p_calm", { ...form, nameUk: "Перший" });
    expect((await olena("PUT", "/admin/products/p_calm", { ...form, nameUk: "Другий" })).body.error.code).toBe("VERSION_CONFLICT");
    expect((await get("p_calm")).nameUk).toBe("Перший");
  });

  it("a sale while the form is open: an untouched stock is not put back, a touched one is refused", async () => {
    const form = formOf(await get("p_calm"));
    const { tenant } = await visit(api.t.db, OLENA.id);
    const level = new Map([["v_calm_150", { stock: 24, reserved: 0 }]]);
    await rawBatch(api.t.db, moveStockSql(tenant.id, [{ variantId: "v_calm_150", qty: 4 }], "sell", level));
    expect((await olena("PUT", "/admin/products/p_calm", { ...form, shortUk: "Нове" })).status).toBe(200);
    expect((await get("p_calm")).variants[0]!.stock).toBe(20);
    const again = formOf(await get("p_calm"));
    await rawBatch(api.t.db, moveStockSql(tenant.id, [{ variantId: "v_calm_150", qty: 1 }], "sell", null));
    again.variants[0]!.stock = 50;
    expect((await olena("PUT", "/admin/products/p_calm", again)).body.error.code).toBe("VERSION_CONFLICT");
    expect((await get("p_calm")).variants[0]!.stock).toBe(19);
  });

  it("goods of an unpaid order: the variant can't be removed nor go below them", async () => {
    const { tenant } = await visit(api.t.db, OLENA.id);
    await rawBatch(api.t.db, moveStockSql(tenant.id, [{ variantId: "v_calm_150", qty: 3 }], "reserve", new Map([["v_calm_150", { stock: 24, reserved: 0 }]])));
    const form = formOf(await get("p_calm"));
    expect(await olena("PUT", "/admin/products/p_calm", { ...form, variants: [form.variants[1]!] })).toMatchObject({ status: 422, body: { error: { details: { fields: ["stock"], reserved: 3 } } } });
    form.variants[0]!.stock = 2;
    expect((await olena("PUT", "/admin/products/p_calm", form)).status).toBe(422);
    form.variants[0]!.stock = 3;
    expect((await olena("PUT", "/admin/products/p_calm", form)).status).toBe(200);
    expect(one("select stock, reserved from variants where id = 'v_calm_150'")).toEqual({ stock: 3, reserved: 3 });
  });

  it("hidden: gone from the catalog and its page, still in the owner's list and in old orders", async () => {
    await olena("PATCH", "/admin/products/p_calm/visible", { visible: false });
    expect(await card("p_calm")).toBeUndefined();
    expect((await olena("GET", "/products/p_calm")).status).toBe(404);
    expect((await get("p_calm")).visible).toBe(false);
    await olena("PATCH", "/admin/products/p_calm/visible", { visible: true });
    expect(await card("p_calm")).toBeTruthy();
  });

  it("words of the preset that are in no text survive an edit", () => {
    const melt = preset().products.find((p) => p.id === "p_melt")!;
    expect(extraWords(melt).split(" ")).toEqual(expect.arrayContaining(["демакіяж", "remover"]));
  });

  it("the demo's budget: no copy of the section for a visitor who has spent the day's changes", async () => {
    api.t.sqlite.exec("update tenants set demo_changes = 295");
    expect((await olena("PATCH", "/admin/products/p_calm/visible", { visible: false })).body.error.code).toBe("DEMO_LIMIT");
    expect(one<{ m: number }>("select materialized m from tenants").m).toBe(0);
  });

  it("a manager and a buyer are refused", async () => {
    for (const [view, code] of [["manager", "OWNER_ONLY"], ["buyer", "FORBIDDEN"]] as const) {
      await olena("POST", "/demo/view", { view });
      for (const [method, path] of [["GET", "products"], ["POST", "products"], ["PUT", "products/p_calm"], ["PATCH", "products/p_calm/visible"], ["POST", "categories"], ["DELETE", "categories/c_sets"], ["POST", "media"], ["PUT", "settings"], ["POST", "team/invite"], ["DELETE", "team/101"]] as const) {
        expect((await olena(method, `/admin/${path}`, method === "GET" ? undefined : {})).body.error.code, `${view} ${path}`).toBe(code);
      }
    }
  });

  it("AC-06: one visitor's changes do not reach another", async () => {
    await olena("PUT", "/admin/products/p_calm", { ...formOf(await get("p_calm")), nameUk: "Моє" });
    const ihor = api.as(IHOR);
    await ihor("POST", "/demo/view", { view: "owner" });
    expect((await get("p_calm", ihor)).nameUk).toContain("гель");
    await ihor("PUT", "/admin/products/p_calm", { ...formOf(await get("p_calm", ihor)), nameUk: "Його" });
    expect((await get("p_calm")).nameUk).toBe("Моє");
  });
});

describe("A-02: categories", () => {
  const cats = async () => (await olena("GET", "/shop")).body.categories.map((c: { id: string }) => c.id);

  it("add, rename, order, delete an empty one", async () => {
    const { body } = await olena("POST", "/admin/categories", { nameUk: "Тіло", nameEn: "", icon: "leaf" });
    const before = await cats();
    expect(before.at(-1)).toBe(body.id);
    expect((await olena("GET", "/shop")).body.categories.at(-1)).toMatchObject({ nameEn: "Тіло", icon: "leaf", tint: "c1" });
    expect((await olena("PUT", `/admin/categories/${body.id}`, { nameUk: "Для тіла", nameEn: "Body", icon: "bath" })).status).toBe(200);
    const ids = [body.id, ...before.slice(0, -1)];
    expect((await olena("PUT", "/admin/categories/order", { ids })).status).toBe(200);
    expect(await cats()).toEqual(ids);
    expect((await olena("PUT", "/admin/categories/order", { ids: ids.slice(1) })).body.error.code).toBe("VERSION_CONFLICT");
    expect((await olena("DELETE", `/admin/categories/${body.id}`)).status).toBe(200);
    expect(await cats()).toHaveLength(6);
  });

  it("one with products, also hidden ones, stays; an unknown icon is refused", async () => {
    expect(await olena("DELETE", "/admin/categories/c_sets")).toMatchObject({ status: 422, body: { error: { details: { products: expect.any(Number) } } } });
    expect((await olena("POST", "/admin/categories", { nameUk: "X", nameEn: "", icon: "skull" })).status).toBe(422);
    expect((await olena("PUT", "/admin/categories/c_nope", { nameUk: "X", nameEn: "", icon: "leaf" })).status).toBe(404);
  });
});

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 7)]);
async function upload(over: Record<string, Blob | string | null> = {}, user = OLENA) {
  const form = new FormData();
  for (const w of [1600, 800, 400, 160]) form.set(String(w), new Blob([JPEG]), "x.jpg");
  form.set("w", "1200");
  form.set("h", "1600");
  for (const [k, v] of Object.entries(over)) if (v === null) form.delete(k); else form.set(k, v);
  const res = await app.request("/api/admin/media", { method: "POST", headers: { Authorization: `tma ${await signInitData(user, NOW / 1000)}` }, body: form }, api.env);
  return { status: res.status, body: (await res.json()) as any };
}

describe("photos", () => {
  it("four files go to the private channel; the product shows them, the first is the main one", async () => {
    const { status, body } = await upload();
    expect(status).toBe(200);
    expect(tg.calls.filter((c) => c.method === "sendDocument").map((c) => [c.body.chat_id, c.body.disable_content_type_detection])).toEqual(Array(4).fill(["-100500", "true"]));
    const calm = await get("p_calm");
    expect((await olena("PUT", "/admin/products/p_calm", { ...formOf(calm), images: [body.src, ...calm.images.slice(0, 2)] })).status).toBe(200);
    expect((await card("p_calm")).image).toBe(body.src);
    expect((await get("p_calm")).images).toEqual([body.src, ...calm.images.slice(0, 2)]);
    expect(one(`select w, h, sort from product_images where src = '${body.src}'`)).toEqual({ w: 1200, h: 1600, sort: 1 });
  });

  it("AC-10: /media/tg gives the uploaded file and nothing else", async () => {
    const id = (await upload()).body.src.slice(3);
    const file = (path: string) => app.request(`/media/tg/${path}`, {}, api.env);
    const ok = await file(`${id}-400`);
    expect([ok.status, ok.headers.get("Content-Type"), ok.headers.get("X-Content-Type-Options"), ok.headers.get("Cache-Control")]).toEqual([200, "image/jpeg", "nosniff", "public, max-age=2592000, immutable"]);
    expect(Buffer.from(await ok.arrayBuffer())).toEqual(JPEG);
    const asked = tg.calls.length;
    // A real file of the bot, but not of a product: its own id opens nothing.
    for (const path of ["file_1", "file_1-400", `${id}-500`, `${id}`, `${crypto.randomUUID()}-400`, "..%2f..%2fsecret"]) expect((await file(path)).status, path).toBe(404);
    expect(tg.calls.length).toBe(asked);
  });

  it("Telegram is down → 502 for a picture, the token is in no log", async () => {
    const id = (await upload()).body.src.slice(3);
    tg.fail = { code: 500, description: "x" };
    expect((await app.request(`/media/tg/${id}-400`, {}, api.env)).status).toBe(502);
    tg.fail = null;
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("test-token");
  });

  it("only pictures, only all four, only small ones", async () => {
    expect((await upload({ "400": new Blob(["<svg onload=alert(1)>"]) })).body.error.details.fields).toEqual(["type"]);
    expect((await upload({ "160": null })).body.error.details.fields).toEqual(["160"]);
    expect((await upload({ w: "0" })).body.error.details.fields).toEqual(["w"]);
    expect((await upload({ "1600": new Blob([JPEG, Buffer.alloc(5 * 1024 * 1024)]) })).body.error.details.fields).toEqual(["size"]);
    expect(tg.files.size).toBe(0);
    expect(imageType(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("image/webp");
    expect(imageType(new TextEncoder().encode("GIF89a"))).toBeNull();
  });

  it("another shop's photo can't be put on a product", async () => {
    await api.as(IHOR)("POST", "/demo/view", { view: "owner" });
    const { src } = (await upload({}, IHOR)).body;
    expect((await olena("POST", "/admin/products", { ...NEW, images: [src] })).body.error.details.fields).toEqual(["images"]);
    const { tenant } = await visit(api.t.db, OLENA.id);
    expect(await mediaOf(api.t.db, tenant.id, [src.slice(3)])).toEqual([]);
  });

  it("the demo's visitor has 20 photos a day; without the channel there are no uploads", async () => {
    const { tenant } = await visit(api.t.db, OLENA.id);
    for (let i = 0; i < 20; i++) api.t.sqlite.prepare("insert into media values (?, ?, '{}', 'image/jpeg', 1, 1, ?)").run(`m${i}`, tenant.id, NOW - 1000);
    expect((await upload()).body.error.code).toBe("DEMO_LIMIT");
    clock.now = () => NOW + 24 * 3_600_000;
    api.t.sqlite.exec("update media set created_at = created_at - 86400000");
    clock.now = () => NOW;
    expect((await upload()).status).toBe(200);
    api.env.MEDIA_CHAT_ID = "";
    expect((await upload()).status).toBe(404);
    expect((await olena("GET", "/admin/products")).body.uploads).toBe(false);
  });
});

describe("A-10: the shop's settings", () => {
  it("one field at a time; the buyer's shop has it at once", async () => {
    expect((await olena("PUT", "/admin/settings", { name: "Мій магазин" })).body.name).toBe("Мій магазин");
    await olena("PUT", "/admin/settings", { contacts: { phone: "+380441112233", telegram: "shop", instagram: "" } });
    await olena("PUT", "/admin/settings", { pickup: null });
    const { body } = await olena("GET", "/shop");
    expect(body).toMatchObject({ name: "Мій магазин", settings: { contacts: { phone: "+380441112233" }, pickup: null, descriptionUk: "Догляд за шкірою в Telegram." } });
    expect((await olena("GET", "/me")).body.me.shopName).toBe("Мій магазин");
  });

  it("null stays null: «never free» does not become the default", async () => {
    expect((await olena("PUT", "/admin/settings", { freeDeliveryFrom: null })).body.settings.freeDeliveryFrom).toBeNull();
    expect((await olena("GET", "/admin/settings")).body.settings.freeDeliveryFrom).toBeNull();
  });

  it("two fields saved at the same time do not undo each other", async () => {
    const { tenant } = await visit(api.t.db, OLENA.id);
    await Promise.all([rawBatch(api.t.db, patchSettingsSql(tenant.id, undefined, { codEnabled: false })), rawBatch(api.t.db, patchSettingsSql(tenant.id, undefined, { descriptionUk: `"'; drop` }))]);
    expect((await olena("GET", "/admin/settings")).body.settings).toMatchObject({ codEnabled: false, descriptionUk: `"'; drop` });
  });

  it("refuses an empty name, a day that ends before it starts, unknown fields, nothing", async () => {
    const hours = { from: "20:00", to: "10:00" };
    for (const bad of [{ name: " " }, { managerHours: hours }, { pickup: { addressUk: "Київ", addressEn: "", hours } }, { pickup: { addressUk: "", addressEn: "", hours: { from: "10:00", to: "20:00" } } }, { mode: "production" }, { holdMin: 0 }, {}]) {
      expect((await olena("PUT", "/admin/settings", bad)).status, JSON.stringify(bad)).toBe(422);
    }
  });
});

describe("A-10: the team", () => {
  async function shop() {
    api.env.MODE = "production";
    const tenant = await productionShop(api.t.db, [OLENA.id]);
    return { tenant, ihor: api.as(IHOR) };
  }
  const start = (from: typeof IHOR, param: string) =>
    app.request("/bot/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 1, message: { message_id: 1, date: 1, chat: { id: from.id, type: "private" }, from: { ...from, is_bot: false }, text: `/start ${param}`, entities: [{ type: "bot_command", offset: 0, length: 6 }] } }) }, api.env);
  const lastText = () => String(tg.calls.filter((c) => c.method === "sendMessage").at(-1)?.body.text);

  it("AC-08: the link lets one person in as a manager, once", async () => {
    const { ihor } = await shop();
    const { link } = (await olena("POST", "/admin/team/invite")).body;
    const param = /\?start=(inv_[\w-]+)$/.exec(link)![1]!;
    expect(param.length).toBeLessThanOrEqual(64);
    expect((await ihor("GET", "/admin/home")).status).toBe(403);
    await start(IHOR, param);
    expect(lastText()).toContain("joined <b>Shop</b> as a manager");
    expect((await ihor("GET", "/admin/home")).status).toBe(200);
    expect((await ihor("GET", "/admin/team")).body.error.code).toBe("OWNER_ONLY");
    await start({ id: 103, first_name: "Third" }, param);
    expect(lastText()).toContain("invalid or already used");
    expect((await olena("GET", "/admin/team")).body.members).toMatchObject([{ tgId: 101, role: "owner", you: true }, { tgId: 102, role: "manager", you: false }]);
  });

  it("AC-08: two people at once, a day later, a forged one, another shop's one", async () => {
    const { tenant } = await shop();
    const { db } = api.t;
    for (const id of [201, 202]) await visitProduction(id);
    const p = await createInvite(db, tenant.id, 101, "link-secret", NOW);
    const results = await Promise.all([acceptInvite(db, tenant.id, 201, p, "link-secret", NOW), acceptInvite(db, tenant.id, 202, p, "link-secret", NOW)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(one("select count(*) n from memberships where role = 'manager'")).toEqual({ n: 1 });
    const old = await createInvite(db, tenant.id, 101, "link-secret", NOW);
    expect(await acceptInvite(db, tenant.id, 202, old, "link-secret", NOW + INVITE_MS)).toBe(false);
    for (const bad of [old.slice(0, -1) + (old.endsWith("0") ? "1" : "0"), "inv_", "inv_x_y", old + "0"]) expect(await acceptInvite(db, tenant.id, 202, bad, "link-secret", NOW), bad).toBe(false);
    expect(await acceptInvite(db, "other", 202, old, "link-secret", NOW)).toBe(false);
    expect(await acceptInvite(db, tenant.id, 202, old, undefined, NOW)).toBe(false);
    expect(await acceptInvite(db, tenant.id, 202, old, "link-secret", NOW + INVITE_MS - 1)).toBe(true);
  });
  const visitProduction = (id: number) => api.as({ id, first_name: `U${id}` })("GET", "/me");

  it("an owner who opens an invitation stays an owner", async () => {
    const { tenant } = await shop();
    const p = await createInvite(api.t.db, tenant.id, 101, "link-secret", NOW);
    await acceptInvite(api.t.db, tenant.id, 101, p, "link-secret", NOW);
    expect(one("select role from memberships where tg_id = 101")).toEqual({ role: "owner" });
  });

  it("a removed manager loses the admin part at once; an owner can't be removed", async () => {
    const { tenant, ihor } = await shop();
    await visitProduction(102);
    await acceptInvite(api.t.db, tenant.id, 102, await createInvite(api.t.db, tenant.id, 101, "link-secret", NOW), "link-secret", NOW);
    expect((await ihor("GET", "/admin/orders")).status).toBe(200);
    expect((await olena("DELETE", "/admin/team/102")).status).toBe(200);
    expect((await ihor("GET", "/admin/orders")).status).toBe(403);
    for (const id of ["101", "102", "x"]) expect((await olena("DELETE", `/admin/team/${id}`)).status).toBe(404);
  });

  it("in the demo nobody can be invited", async () => {
    expect((await olena("GET", "/admin/team")).body).toMatchObject({ canInvite: false, members: [{ tgId: 101, role: "owner" }] });
    expect((await olena("POST", "/admin/team/invite")).status).toBe(404);
    await start(IHOR, `inv_${"0".repeat(24)}_${"0".repeat(32)}`);
    expect(lastText()).toContain("invalid or already used");
  });
});

it("SHOP_SECTIONS: «products» is the first bit (the tests above rely on it)", () => expect(SHOP_SECTIONS[0]).toBe("products"));
