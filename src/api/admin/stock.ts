// Stock of every variant (A-03): a list for the whole shop, a number for one variant.
import { Hono } from "hono";
import { setStockSchema, type StockRowDto } from "../../../shared/types";
import { setStock } from "../../data/setStock";
import { body, type AppEnv } from "../context";

export const adminStockRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { source, tenant } = c.var.ctx;
    const { categories, products } = await source.catalog(tenant);
    const place = new Map(categories.map((x) => [x.id, x.sort]));
    const rows = [...products]
      .sort((a, b) => (place.get(a.categoryId) ?? 0) - (place.get(b.categoryId) ?? 0) || a.sort - b.sort)
      .flatMap(({ id, nameUk, nameEn, categoryId, visible, images, variants }) =>
        variants.map((v): StockRowDto => ({ variantId: v.id, productId: id, nameUk, nameEn, labelUk: v.labelUk, labelEn: v.labelEn, image: images[0]?.src ?? null, categoryId, visible, stock: v.stock, reserved: v.reserved })),
      );
    return c.json({ rows });
  })
  .patch("/:variantId", async (c) => {
    const { db, source, tenant, now, tz } = c.var.ctx;
    const { stock, was } = await body(c, setStockSchema);
    return c.json({ level: await setStock(db, source, tenant, c.req.param("variantId"), { stock, was, now, tz }) });
  });
