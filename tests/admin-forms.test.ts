// Forms of the owner's part: what is typed → what is sent.
import { describe, expect, it } from "vitest";
import { saveProductSchema, type AdminProductDto } from "../shared/types";
import { fit } from "../webapp/src/lib/photoSize";
import { moneyChars, parseMoney, showMoney } from "../webapp/src/lib/money";
import { check, emptyForm, move, newIngredient, newVariant, toForm, toSave, untranslated, type ProductForm } from "../webapp/src/lib/productForm";

const PRODUCT: AdminProductDto = {
  id: "p", version: 3, categoryId: "c", nameUk: "Гель", nameEn: "Gel", shortUk: "", shortEn: "", descUk: "", descEn: "", usageUk: "", usageEn: "", cautionsUk: "", cautionsEn: "",
  ingredients: [{ name: "Пантенол", name_en: "Panthenol", role_uk: "", role_en: "" }], skinTypes: 1, concerns: 2, badges: 0, visible: true, images: ["/media/x"],
  variants: [{ id: "v", labelUk: "150 мл", labelEn: "150 ml", amount: 150, unit: "ml", price: 34_050, oldPrice: null, stock: 24, reserved: 2 }],
};
const filled = (): ProductForm => ({ ...emptyForm("c"), nameUk: "Крем", variants: [{ ...newVariant(), amount: "50", price: "450" }] });

describe("money in a field", () => {
  it("reads what people type", () => {
    expect(["490", "490,5", "490.05", "1 200", "0", "", "abc", "1,2,3", "5.", "12.345"].map(parseMoney)).toEqual([49_000, 49_050, 49_005, 120_000, 0, null, null, null, null, null]);
    expect([49_000, 49_050, 49_005, 5].map(showMoney)).toEqual(["490", "490,50", "490,05", "0,05"]);
    for (const n of [1, 99, 100, 34_999, 10_000_000]) expect(parseMoney(showMoney(n))).toBe(n);
    expect(moneyChars("1 2a0₴,50")).toBe("120,50");
  });
});

describe("the product's form", () => {
  it("opened and saved untouched: the same product", () => {
    const saved = toSave(toForm(PRODUCT));
    expect(saveProductSchema.safeParse(saved).success).toBe(true);
    expect(saved).toMatchObject({ version: 3, nameUk: "Гель", ingredients: PRODUCT.ingredients, variants: [{ id: "v", price: 34_050, oldPrice: null, stock: 24, was: 24 }] });
    expect(saved).not.toHaveProperty("id");
  });

  it("names what is wrong; a checked form passes the server's own rules", () => {
    const empty = emptyForm("c");
    expect(check(empty)).toMatchObject({ name: true, any: true, variants: { [empty.variants[0]!.key]: ["amount", "price"] } });
    const f = filled();
    expect(check(f).any).toBe(false);
    expect(saveProductSchema.safeParse(toSave(f)).success).toBe(true);
    const one = (patch: object) => Object.values(check({ ...f, variants: [{ ...f.variants[0]!, ...patch }] }).variants).flat();
    expect(one({ price: "0" })).toEqual(["price"]);
    expect(one({ oldPrice: "450" })).toEqual(["oldPrice"]);
    expect(one({ oldPrice: "," })).toEqual(["oldPrice"]);
    expect(one({ oldPrice: "500" })).toEqual([]);
    // The server takes up to 100 000 ₴: the form says so itself, and 99 999 ₴ is fine without an old price below it.
    expect(one({ price: "99999" })).toEqual([]);
    expect(one({ price: "100000" })).toEqual([]);
    expect(one({ price: "100001" })).toEqual(["priceMax"]);
    expect(one({ price: "99999", oldPrice: "620" })).toEqual(["oldPrice"]);
    expect(one({ price: "99999", oldPrice: "100001" })).toEqual(["oldPriceMax"]);
    expect(one({ amount: "0" })).toEqual(["amount"]);
    // Below what unpaid orders hold; the number as it was may stay.
    expect(one({ reserved: 3, was: 5, stock: "2" })).toEqual(["stock"]);
    expect(one({ reserved: 3, was: 2, stock: "2" })).toEqual([]);
  });

  it("an ingredient without a name is not sent; an empty stock is zero", () => {
    const f = filled();
    f.ingredients = [newIngredient()];
    f.variants[0]!.stock = "";
    expect(toSave(f)).toMatchObject({ ingredients: [], variants: [{ stock: 0 }] });
  });

  it("«no translation» only where there is something to translate", () => {
    expect(untranslated(toForm(PRODUCT))).toBe(false);
    expect(untranslated({ ...toForm(PRODUCT), descUk: "Опис" })).toBe(true);
  });

  it("moves a photo to its new place", () => {
    expect([move([1, 2, 3], 0, 2), move([1, 2, 3], 2, 0), move([1, 2, 3], 1, 1)]).toEqual([[2, 3, 1], [3, 1, 2], [1, 2, 3]]);
  });
});

it("photo sizes: never enlarged, never longer than 1600", () => {
  expect(fit(4000, 3000, 1600)).toEqual({ w: 1600, h: 1200 });
  expect(fit(3000, 4000, 1600)).toEqual({ w: 1200, h: 1600 });
  expect(fit(3000, 4000, 400)).toEqual({ w: 400, h: 533 });
  expect(fit(300, 200, 800)).toEqual({ w: 300, h: 200 });
  expect(fit(8000, 10, 160)).toEqual({ w: 160, h: 1 });
});
