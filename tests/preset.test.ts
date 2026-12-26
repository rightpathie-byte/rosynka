// The demo catalog is the one in docs/03-brand.md §4.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromMask, MEDIA_WIDTHS, SKIN_TYPES, staticImage } from "../shared/constants";
import { DEFAULT_SETTINGS, ingredientSchema, parseSettings, settingsSchema } from "../shared/types";
import { newFacts, problemOf } from "../src/ai/guard";
import { availability } from "../src/shop/stock";
import { preset } from "./helpers/shop";

const p = preset();
const variants = p.products.flatMap((x) => x.variants);
const images = p.products.flatMap((x) => x.images);

/** Rows of table 4.3: «| 1 | Calm — … / Calm … | C1 | … | 150 мл: 340 · 24; … | Хіт |». */
const rows = readFileSync("docs/03-brand.md", "utf8")
  .split("\n")
  .filter((l) => /^\| \d+ \| .* \| C[1-6] \|/.test(l))
  .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

describe("preset cosmetics", () => {
  it("6 categories, 29 products, 34 variants, 4 promo codes, 3 banners; ids are unique and deterministic", () => {
    expect([p.categories.length, p.products.length, variants.length, p.promos.length, p.banners.length]).toEqual([6, 29, 34, 4, 3]);
    for (const list of [p.categories, p.products, variants, p.promos, p.banners, images]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    for (const x of p.products) expect(x.id).toMatch(/^p_[a-z]+$/);
    for (const v of variants) expect(v.id).toBe(`${v.productId.replace("p_", "v_")}_${v.amount}`);
  });

  it("names, categories, prices, old prices, stock and badges are those of the document", () => {
    expect(rows).toHaveLength(29);
    const kop = (v: string | undefined) => (v === undefined ? null : Number(v.replace(/\s/g, "")) * 100);
    rows.forEach(([n, name, category, , , , sizes, badge], i) => {
      const x = p.products[i]!;
      expect(`${x.nameUk} / ${x.nameEn}`, n).toBe(name);
      expect(p.categories.findIndex((c) => c.id === x.categoryId) + 1, name).toBe(Number(category!.slice(1)));
      const numbers = sizes!.replace(/\*/g, "").split(";").map((s) => {
        const m = /^(?:.*: )?([\d\s]+?)(?: \(([\d\s]+)\))? · (\d+)$/.exec(s.trim())!;
        return [kop(m[1]), kop(m[2]), Number(m[3])];
      });
      expect(x.variants.map((v) => [v.price, v.oldPrice, v.stock]), name).toEqual(numbers);
      expect(x.badges, name).toBe(badge === "Хіт" ? 1 : badge === "Новинка" ? 2 : 0);
    });
  });

  it("skin types are those of the document", () => {
    const UK = { dry: "суха", normal: "нормальна", combination: "комбінована", oily: "жирна", sensitive: "чутлива" } as const;
    rows.forEach(([, name, , skin], i) => {
      const expected = SKIN_TYPES.filter((s) => (skin === "усі, крім чутливої" ? s !== "sensitive" : skin!.startsWith("усі") || skin!.includes(UK[s])));
      expect(fromMask(SKIN_TYPES, p.products[i]!.skinTypes), name).toEqual(expected);
    });
  });

  it("edge cases for the demo: Mist is sold out, 2 of Vitamin C left", () => {
    const of = (id: string) => availability(variants.find((v) => v.id === id)!);
    expect(of("v_mist_100")).toEqual({ state: "sold_out" });
    expect(of("v_vitaminc_30")).toEqual({ state: "low", left: 2 });
  });

  it("every text is there in both languages, without medical promises", () => {
    for (const x of p.products) {
      for (const text of [x.shortUk, x.shortEn, x.descUk, x.descEn, x.usageUk, x.usageEn]) expect(text.length, x.id).toBeGreaterThan(15);
      for (const i of x.ingredients) expect(ingredientSchema.safeParse(i).success).toBe(true);
      const english = [x.nameEn, x.shortEn, x.descEn, x.usageEn, x.cautionsEn, ...x.ingredients.flatMap((i) => [i.name_en, i.role_en]), ...x.variants.map((v) => v.labelEn)];
      expect(english.join(" "), x.id).not.toMatch(/[а-яіїєґ]/i);
      expect([x.shortUk, x.shortEn, x.descUk, x.descEn].join(" "), x.id).not.toMatch(/лікує|виліков|усуває|акне|\bcures?\b|\btreats?\b|acne/i);
    }
    expect(p.products.filter((x) => x.cautionsUk).map((x) => x.id)).toEqual(["p_vitaminc", "p_retinal", "p_azelaic"]);
  });

  it("photo paths: /media/rosynka/<product>-<kind>-<width>.webp", () => {
    for (const i of images) expect(staticImage(i.src, 400)).toMatch(/^\/media\/rosynka\/(p_[a-z]+-(hero|hand)|tx_[a-z-]+)-400\.webp$/);
    for (const x of p.products) expect(x.images[0]!.src).toBe(`/media/rosynka/${x.id}-hero`);
    // The raw photos are only on the author's computer.
    if (existsSync("assets")) for (const i of images) expect(existsSync(`assets/${i.src.split("/").pop()}.jpeg`), i.src).toBe(true);
  });

  it("settings: valid, and a broken or missing field falls back to its default", () => {
    expect(settingsSchema.parse(p.settings)).toEqual(p.settings);
    expect(parseSettings(JSON.stringify({ holdMin: 30, aiDailyLimit: "many", freeDeliveryFrom: null }))).toEqual({ ...DEFAULT_SETTINGS, holdMin: 30, freeDeliveryFrom: null });
    for (const bad of [null, "", "{", "[]", "7"]) expect(parseSettings(bad)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("stage 12: content", () => {
  const texts = p.products.flatMap((x) => [x.shortUk, x.shortEn, x.descUk, x.descEn, x.usageUk, x.usageEn, x.cautionsUk, x.cautionsEn].map((text) => [x.id, text] as const));

  it("every product has a description of 2–3 sentences and its use, in both languages", () => {
    for (const x of p.products) {
      for (const text of [x.descUk, x.descEn]) expect(text.split(/[.!?](?:\s|$)/).filter(Boolean).length, `${x.id}: ${text}`).toBeGreaterThanOrEqual(2);
      expect(x.descUk, x.id).toMatch(/[а-яіїєґ]/i);
      expect([x.descEn, x.usageEn].join(" "), x.id).not.toMatch(/[а-яіїєґ]/i);
      expect([x.descUk, x.usageUk].join(" "), x.id).not.toMatch(/[ыэъё]/i);
      expect(x.usageUk && x.usageEn, x.id).toBeTruthy();
      expect([x.descUk, x.descEn, x.usageUk, x.usageEn].every((s) => s.length <= 700), x.id).toBe(true);
    }
  });

  it("no medical promises anywhere in the preset", () => {
    for (const [id, text] of texts) expect(problemOf(text, newFacts(), { prices: [], freeDeliveryFrom: null }), `${id}: ${text}`).toBeNull();
  });

  it("every photo of the preset is made, in all four sizes", () => {
    const photos = [...p.products.flatMap((x) => x.images.map((i) => i.src)), ...p.banners.map((b) => b.image!), ...Object.values(p.covers), ...["onb_1", "onb_2", "onb_3", "avatar"].map((n) => `/media/rosynka/${n}`)];
    expect(new Set(photos).size).toBe(62);
    for (const src of new Set(photos)) for (const w of MEDIA_WIDTHS) expect(existsSync(`webapp/public${staticImage(src, w)}`), `${src} ${w}`).toBe(true);
  });
});
