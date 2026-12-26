// The product's form (F-A3): what is typed ↔ what the server saves, and what is wrong with it.
import { MAX_PRICE, MAX_STOCK, type Unit } from "../../../shared/constants";
import type { AdminProductDto, Ingredient, SaveProduct } from "../../../shared/types";
import { parseMoney, showMoney } from "./money";

export interface VariantForm {
  /** For React: a new variant has no id. */
  key: string;
  id: string | null;
  amount: string;
  unit: Unit;
  price: string;
  oldPrice: string;
  stock: string;
  was: number | null;
  reserved: number;
}

type Texts = Pick<SaveProduct, "nameUk" | "nameEn" | "shortUk" | "shortEn" | "descUk" | "descEn" | "usageUk" | "usageEn" | "cautionsUk" | "cautionsEn">;

export interface ProductForm extends Texts {
  version: number | null;
  categoryId: string;
  ingredients: (Ingredient & { key: string })[];
  skinTypes: number;
  concerns: number;
  badges: number;
  visible: boolean;
  images: string[];
  variants: VariantForm[];
}

export const TEXT_FIELDS = ["name", "short", "desc", "usage", "cautions"] as const;
export type TextName = (typeof TEXT_FIELDS)[number];
export const TEXT_MAX: Record<TextName, number> = { name: 120, short: 300, desc: 3000, usage: 2000, cautions: 1000 };

let keys = 0;
export const newKey = (): string => `n${++keys}`;
export const newVariant = (like?: VariantForm): VariantForm => ({ key: newKey(), id: null, amount: "", unit: like?.unit ?? "ml", price: "", oldPrice: "", stock: "0", was: null, reserved: 0 });
export const newIngredient = () => ({ key: newKey(), name: "", name_en: "", role_uk: "", role_en: "" });

export const emptyForm = (categoryId: string): ProductForm => ({
  version: null, categoryId, nameUk: "", nameEn: "", shortUk: "", shortEn: "", descUk: "", descEn: "", usageUk: "", usageEn: "", cautionsUk: "", cautionsEn: "",
  ingredients: [], skinTypes: 0, concerns: 0, badges: 0, visible: true, images: [], variants: [newVariant()],
});

export function toForm({ id: _, variants, ingredients, ...p }: AdminProductDto): ProductForm {
  return {
    ...p,
    ingredients: ingredients.map((i) => ({ ...i, key: newKey() })),
    variants: variants.map((v) => ({
      key: v.id, id: v.id, amount: String(v.amount), unit: v.unit, price: showMoney(v.price), oldPrice: v.oldPrice === null ? "" : showMoney(v.oldPrice), stock: String(v.stock), was: v.stock, reserved: v.reserved,
    })),
  };
}

export type VariantError = "amount" | "price" | "priceMax" | "oldPrice" | "oldPriceMax" | "stock";
export interface FormErrors {
  name: boolean;
  variants: Record<string, VariantError[]>;
  any: boolean;
}

function variantErrors(v: VariantForm): VariantError[] {
  const price = parseMoney(v.price);
  const old = v.oldPrice === "" ? null : parseMoney(v.oldPrice);
  const amount = Number(v.amount);
  const stock = Number(v.stock || 0);
  return [
    ...(Number.isInteger(amount) && amount >= 1 && amount <= 100_000 ? [] : ["amount" as const]),
    ...(price !== null && price > 0 ? [] : ["price" as const]),
    ...(price !== null && price > MAX_PRICE ? ["priceMax" as const] : []),
    ...(v.oldPrice !== "" && (old === null || old <= (price ?? 0)) ? ["oldPrice" as const] : []),
    ...(old !== null && old > MAX_PRICE ? ["oldPriceMax" as const] : []),
    // Goods of unpaid orders: the shop has already promised them.
    ...(stock > MAX_STOCK || (stock !== v.was && stock < v.reserved) ? ["stock" as const] : []),
  ];
}

export function check(f: ProductForm): FormErrors {
  const variants = Object.fromEntries(f.variants.map((v) => [v.key, variantErrors(v)] as const).filter(([, e]) => e.length > 0));
  const name = f.nameUk.trim() === "";
  return { name, variants, any: name || Object.keys(variants).length > 0 };
}

/** A checked form → the request. */
export function toSave({ ingredients, variants, ...f }: ProductForm): SaveProduct {
  return {
    ...f,
    ingredients: ingredients.filter((i) => i.name.trim() !== "").map(({ key: _, ...i }) => i),
    variants: variants.map((v) => ({
      id: v.id, amount: Number(v.amount), unit: v.unit, price: parseMoney(v.price) ?? 0, oldPrice: v.oldPrice === "" ? null : parseMoney(v.oldPrice), stock: Number(v.stock || 0), was: v.was,
    })),
  };
}

/** Some Ukrainian text has no English one: buyers with English see the Ukrainian. */
export const untranslated = (f: Texts): boolean => TEXT_FIELDS.some((k) => f[`${k}Uk`].trim() !== "" && f[`${k}En`].trim() === "");

export function move<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [x] = next.splice(from, 1);
  if (x !== undefined) next.splice(to, 0, x);
  return next;
}
