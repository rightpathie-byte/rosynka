// The owner's form → the product in D1 (A-02).
import { UNIT_LABEL } from "../../shared/constants";
import type { SaveProduct } from "../../shared/types";
import { fail } from "../core/http/errors";
import { newId } from "../core/ids";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { wasStopped } from "../db/guard";
import { mediaOf } from "../db/repos/media";
import { saveProductSql, type VariantChange } from "../db/repos/products";
import { searchText } from "../shop/search";
import { ownSection } from "./ownSection";
import type { DataSource, Shop } from "./source";
import type { Product, ProductImage } from "./types";

/** Words the product was found by that are in none of its texts (keywords of the preset): an edit must not lose them. */
export function extraWords(p: Pick<Product, "searchText" | "nameUk" | "nameEn" | "shortUk" | "shortEn" | "ingredients">): string {
  const own = new Set(searchText({ ...p, keywords: "" }).split(" "));
  return p.searchText.split(" ").filter((w) => !own.has(w)).join(" ");
}

function variantsOf(productId: string, form: SaveProduct, before: Product | null): VariantChange[] {
  const known = new Map(before?.variants.map((v) => [v.id, v]));
  const seen = new Set<string>();
  return form.variants.map((v, i) => {
    const old = v.id === null ? undefined : known.get(v.id);
    // Unknown here means it was removed on another phone.
    if (v.id !== null && (!old || v.was === null || seen.has(v.id))) fail("VERSION_CONFLICT");
    if (old) seen.add(old.id);
    const { stock, price, oldPrice, amount, unit } = v;
    // «1 набір» stays while the size does.
    const same = old && old.amount === amount && old.unit === unit;
    return {
      id: old?.id ?? newId(),
      productId,
      labelUk: same ? old.labelUk : `${amount} ${UNIT_LABEL[unit].uk}`,
      labelEn: same ? old.labelEn : `${amount} ${UNIT_LABEL[unit].en}`,
      amount,
      unit,
      price,
      oldPrice,
      stock,
      reserved: 0,
      sku: old?.sku ?? null,
      sort: i + 1,
      was: old ? v.was : null,
    };
  });
}

/** null = the photos have not changed. A photo is one the product already has, or one this shop has uploaded. */
async function imagesOf(db: Db, tenantId: string, productId: string, srcs: readonly string[], before: readonly ProductImage[]): Promise<ProductImage[] | null> {
  if (srcs.length === before.length && srcs.every((s, i) => s === before[i]!.src)) return null;
  const known = new Map(before.map((i) => [i.src, i]));
  const added = srcs.filter((s) => !known.has(s));
  const uploaded = new Map((await mediaOf(db, tenantId, added.map((s) => s.replace(/^tg:/, "")))).map((m) => [`tg:${m.id}`, m]));
  if (new Set(srcs).size !== srcs.length || added.some((s) => !uploaded.has(s))) fail("VALIDATION", { fields: ["images"] });
  return srcs.map((src, i) => {
    const { w, h } = known.get(src) ?? uploaded.get(src)!;
    return { id: known.get(src)?.id ?? newId(), productId, sort: i + 1, src, w, h };
  });
}

/** Returns the product's id. VERSION_CONFLICT — somebody saved it, or a sale changed a stock the owner is changing. */
export async function saveProduct(db: Db, source: DataSource, tenant: Shop, productId: string | null, form: SaveProduct, o: { now: number; tz: string }): Promise<string> {
  if ((productId === null) !== (form.version === null)) fail("VALIDATION", { fields: ["version"] });
  const before = productId === null ? null : ((await source.rawProduct(tenant, productId)) ?? fail("NOT_FOUND"));
  if (before && before.version !== form.version) fail("VERSION_CONFLICT");
  const { categories, products } = await source.rawCatalog(tenant);
  if (!categories.some((c) => c.id === form.categoryId)) fail("VALIDATION", { fields: ["categoryId"] });
  for (const v of before?.variants ?? []) {
    const now = form.variants.find((x) => x.id === v.id);
    if (now ? now.stock !== now.was && now.stock < v.reserved : v.reserved > 0) fail("VALIDATION", { fields: ["stock"], reserved: v.reserved });
  }

  const id = productId ?? newId();
  const variants = variantsOf(id, form, before);
  const images = await imagesOf(db, tenant.id, id, form.images, before?.images ?? []);
  const { version, variants: _v, images: _i, ...texts } = form;
  const shop = await ownSection(db, tenant, "products", o);
  const row = {
    ...texts,
    id,
    ingredients: JSON.stringify(form.ingredients),
    popularity: before?.popularity ?? 0,
    sort: before?.sort ?? Math.max(0, ...products.map((p) => p.sort)) + 1,
    searchText: searchText({ ...form, keywords: before ? extraWords(before) : "" }),
    createdAt: before?.createdAt ?? o.now,
    updatedAt: o.now,
    version: before?.version ?? 1,
  };
  try {
    await rawBatch(db, saveProductSql(shop.id, row, version, variants, images));
  } catch (e) {
    if (wasStopped(e)) fail("VERSION_CONFLICT");
    throw e;
  }
  return id;
}
