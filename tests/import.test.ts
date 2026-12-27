// S-07: the customer's catalog from a table.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/core/clock";
import { kbArticles } from "../src/db/schema";
import { importCatalog, parseCsv, readCatalog, type Parsed } from "../src/data/importCatalog";
import { productionShop, NOW } from "./helpers/shop";
import { OLENA, testApi, type TestApi } from "./helpers/api";

const example = readFileSync("examples/catalog.csv", "utf8");
const good = (csv: string) => {
  const r = readCatalog(parseCsv(csv));
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r as Extract<Parsed, { ok: true }>;
};
const errors = (csv: string) => {
  const r = readCatalog(parseCsv(csv));
  return r.ok ? [] : r.errors;
};
const HEAD = "code,category,name,amount,unit,price,stock\n";

describe("the file", () => {
  it("the example is right: 5 products, one with two sizes", () => {
    const { products, categories } = good(example);
    expect(products.map((p) => p.form.variants.length)).toEqual([2, 1, 1, 1, 1]);
    expect(categories.map((c) => c.nameEn)).toEqual(["Cleansing", "Toners", "Moisturizers", "Sets"]);
    expect(products[0]!.form).toMatchObject({ nameUk: "Гель для вмивання з алое", badges: 1, ingredients: [{ name: "Алое", role_uk: "заспокоює", name_en: "Aloe", role_en: "soothes" }, { name: "Гліцерин" }] });
    expect(products[0]!.form.variants[1]).toMatchObject({ amount: 250, price: 460_00, oldPrice: 520_00, stock: 10 });
  });

  it("commas, quotes, line breaks in a cell, a BOM, Ukrainian units and decimal commas", () => {
    const { products } = good('\uFEFFcode,category,name,description,amount,unit,price,stock\r\na,Креми,"Крем ""Ніч"", денний","Рядок 1\nРядок 2",50,мл,"1 340,50",3\r\n\r\n');
    expect(products[0]!.form).toMatchObject({ nameUk: 'Крем "Ніч", денний', descUk: "Рядок 1\nРядок 2", variants: [{ unit: "ml", price: 134_050 }] });
  });

  it("every mistake is named with its line", () => {
    expect(errors("code,name\na,b")).toEqual([expect.stringContaining("category, amount, unit, price, stock")]);
    expect(errors(`${HEAD}крем,К,Крем,50,ml,100,1`)[0]).toMatch(/^Рядок 2: code/);
    expect(errors(`${HEAD}a,К,Крем,50,oz,сто,1`)).toHaveLength(2);
    expect(errors(`${HEAD}a,К,Крем,50,ml,100,1\na,К,Крем,50,ml,120,1`)[0]).toMatch(/^Рядок 3: такий об'єм/);
    expect(errors(`${HEAD}a,К,,50,ml,100,1`)[0]).toContain("nameUk");
    expect(errors(`${HEAD}a,К,Крем,50,ml,100,1.5`)[0]).toContain("stock");
    expect(errors("code,category,name,amount,unit,price,stock,skin\na,К,Крем,50,ml,100,1,жирна")[0]).toContain("skin");
    expect(errors("")).toEqual(["У файлі немає товарів."]);
  });
});

describe("the shop", () => {
  let api: TestApi;
  let shopId: string;
  const real = clock.now;
  beforeEach(async () => {
    clock.now = () => NOW;
    api = testApi({ MODE: "production" });
    shopId = (await productionShop(api.t.db, [])).id;
  });
  afterEach(() => void (clock.now = real));
  const catalog = async () => (await api.as(OLENA)("GET", "/catalog")).body;
  const run = (csv: string, add = false) => importCatalog(api.t.db, shopId, good(csv), { add, now: NOW });

  it("S-06: a new shop has its own name in Mia's articles, and nothing says it is a demo", async () => {
    const kb = await api.t.db.select().from(kbArticles);
    expect(kb.length).toBeGreaterThan(10);
    expect(JSON.stringify(kb)).not.toMatch(/rosynka|демо|demo/i);
    expect(kb.find((a) => a.section === "about")).toMatchObject({ titleUk: "Shop", bodyUk: expect.stringContaining("Shop — магазин догляду") });
  });

  it("replaces the preset's products; a buyer sees and buys the new ones", async () => {
    expect(await run(example)).toEqual({ added: ["aloe-gel", "green-toner", "day-cream", "night-cream", "gift-set"], skipped: [], categories: 4 });
    const { categories, products } = await catalog();
    expect(categories.map((c: any) => c.nameUk)).toEqual(["Очищення", "Тонери", "Креми", "Набори"]);
    expect(products).toHaveLength(5);
    const shop = (await api.as(OLENA)("GET", "/shop")).body;
    expect(shop.banners.map((b: any) => b.link)).toEqual(["/ai"]);
    expect(shop.hits).toHaveLength(1);
    const r = await api.as(OLENA)("PUT", "/cart/items/v_aloe-gel_250ml", { qty: 2 });
    expect(r.body.cart.totals.total).toBe(920_00);
  });

  it("is refused once there is an order; --add adds only new codes to known categories", async () => {
    await run(example);
    const buyer = api.as(OLENA);
    await buyer("PUT", "/cart/items/v_day-cream_50ml", { qty: 1 });
    const { body: q } = await buyer("POST", "/checkout/quote", { delivery: "nova_poshta" });
    const o = await buyer("POST", "/checkout", { contact: { name: "Олена", phone: "+380671234567" }, delivery: { type: "nova_poshta", city: { name: "Київ" }, warehouse: { name: "Відділення №1" } }, payment: "cod", comment: null, quoteHash: q.hash, seen: q.cart.items.map((i: any) => ({ variantId: i.variantId, price: i.price })) });
    expect(o.status).toBe(200);
    expect(await run(example)).toBe("has_orders");
    expect(await run(`${HEAD}day-cream,Креми,Інша назва,50,ml,1,1\nhand-cream,КРЕМИ,Крем для рук,75,ml,210,30`, true)).toEqual({ added: ["hand-cream"], skipped: ["day-cream"], categories: 0 });
    const { categories, products } = await catalog();
    expect([categories.length, products.length]).toEqual([4, 6]);
    expect(products.find((p: any) => p.id === "p_day-cream").nameUk).toBe("Денний крем");
  });
});
