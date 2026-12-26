// The owner's catalog (A-02): products and categories.
import { Hono } from "hono";
import { CATEGORY_TINTS } from "../../../shared/constants";
import { orderIdsSchema, saveCategorySchema, saveProductSchema, visibleSchema, type AdminProductDto, type AdminProductsDto } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { ownSection } from "../../data/ownSection";
import { saveProduct } from "../../data/saveProduct";
import type { Product } from "../../data/types";
import { rawBatch } from "../../db/batch";
import { deleteCategorySql, insertCategorySql, orderCategoriesSql, setVisibleSql, updateCategorySql } from "../../db/repos/products";
import { available } from "../../shop/stock";
import { body, type AppEnv, type Ctx } from "../context";
import { getPreset } from "../../presets";
import { categoryDto } from "../dto";

const MAX_CATEGORIES = 30;

const productDto = (p: Product): AdminProductDto => {
  const { id, version, categoryId, nameUk, nameEn, shortUk, shortEn, descUk, descEn, usageUk, usageEn, cautionsUk, cautionsEn, ingredients, skinTypes, concerns, badges, visible } = p;
  return {
    id, version, categoryId, nameUk, nameEn, shortUk, shortEn, descUk, descEn, usageUk, usageEn, cautionsUk, cautionsEn, ingredients, skinTypes, concerns, badges, visible,
    images: p.images.map((i) => i.src),
    variants: p.variants.map(({ id, labelUk, labelEn, amount, unit, price, oldPrice, stock, reserved }) => ({ id, labelUk, labelEn, amount, unit, price, oldPrice, stock, reserved })),
  };
};

/** The shop with its products in D1: before any change of them. */
async function own(c: Ctx) {
  const { db, tenant, now, tz } = c.var.ctx;
  return ownSection(db, tenant, "products", { now, tz });
}

const save = async (c: Ctx, id: string | null): Promise<Response> => {
  const { db, source, tenant, now, tz } = c.var.ctx;
  return c.json({ id: await saveProduct(db, source, tenant, id, await body(c, saveProductSchema), { now, tz }) });
};

export const adminProductRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { source, tenant, now, tz } = c.var.ctx;
    const { categories, products } = await source.rawCatalog(tenant);
    const place = new Map(categories.map((x) => [x.id, x.sort]));
    const cover = categoryDto(getPreset(tenant.preset, now, tz).covers);
    const n = new Map<string, number>();
    for (const p of products) n.set(p.categoryId, (n.get(p.categoryId) ?? 0) + 1);
    return c.json({
      categories: categories.map((x) => ({ ...cover(x), products: n.get(x.id) ?? 0 })),
      products: [...products]
        .sort((a, b) => (place.get(a.categoryId) ?? 0) - (place.get(b.categoryId) ?? 0) || a.sort - b.sort)
        .map(({ id, categoryId, nameUk, nameEn, images, visible, variants }) => {
          const prices = variants.map((v) => v.price);
          return { id, categoryId, nameUk, nameEn, image: images[0]?.src ?? null, visible, price: Math.min(...prices), more: new Set(prices).size > 1, stock: variants.reduce((sum, v) => sum + available(v), 0) };
        }),
      uploads: !!c.env.MEDIA_CHAT_ID,
    } satisfies AdminProductsDto);
  })
  .get("/:id", async (c) => {
    const { source, tenant } = c.var.ctx;
    return c.json({ product: productDto((await source.rawProduct(tenant, c.req.param("id"))) ?? fail("NOT_FOUND")) });
  })
  .post("/", (c) => save(c, null))
  .put("/:id", (c) => save(c, c.req.param("id")))
  .patch("/:id/visible", async (c) => {
    const { visible } = await body(c, visibleSchema);
    const { db, source, tenant, now } = c.var.ctx;
    const id = c.req.param("id");
    const p = (await source.rawProduct(tenant, id)) ?? fail("NOT_FOUND");
    if (p.visible !== visible) await rawBatch(db, [setVisibleSql((await own(c)).id, id, visible, now)]);
    return c.json({ visible });
  });

export const adminCategoryRoutes = new Hono<AppEnv>()
  .post("/", async (c) => {
    const form = await body(c, saveCategorySchema);
    const { db, source, tenant } = c.var.ctx;
    const { categories } = await source.rawCatalog(tenant);
    if (categories.length >= MAX_CATEGORIES) fail("VALIDATION", { fields: ["(root)"] });
    const id = newId();
    const shop = await own(c);
    await rawBatch(db, insertCategorySql(shop.id, { ...form, id, tint: `c${(categories.length % CATEGORY_TINTS) + 1}`, sort: Math.max(0, ...categories.map((x) => x.sort)) + 1 }));
    return c.json({ id });
  })
  .put("/order", async (c) => {
    const { ids } = await body(c, orderIdsSchema);
    const { db, source, tenant } = c.var.ctx;
    const known = new Set((await source.rawCatalog(tenant)).categories.map((x) => x.id));
    // A category added or removed on another phone: the order is about another list.
    if (known.size !== ids.length || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) fail("VERSION_CONFLICT");
    await rawBatch(db, [orderCategoriesSql((await own(c)).id, ids)]);
    return c.json({ ok: true });
  })
  .put("/:id", async (c) => {
    const form = await body(c, saveCategorySchema);
    const { db } = c.var.ctx;
    const [r] = await rawBatch(db, [updateCategorySql((await own(c)).id, { ...form, id: c.req.param("id") })]);
    if (r?.meta.changes !== 1) fail("NOT_FOUND");
    return c.json({ ok: true });
  })
  .delete("/:id", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const id = c.req.param("id");
    const { categories, products } = await source.rawCatalog(tenant);
    if (!categories.some((x) => x.id === id)) fail("NOT_FOUND");
    const inside = products.filter((p) => p.categoryId === id).length;
    if (inside > 0) fail("VALIDATION", { fields: ["products"], products: inside });
    const [r] = await rawBatch(db, [deleteCategorySql((await own(c)).id, id)]);
    if (r?.meta.changes !== 1) fail("VERSION_CONFLICT");
    return c.json({ ok: true });
  });
