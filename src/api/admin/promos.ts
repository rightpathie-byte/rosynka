// Promo codes (A-04, F-A5).
import { Hono } from "hono";
import { savePromoSchema, type AdminPromoDto } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { dayRangeUtc, localDate } from "../../core/time";
import { ownSection } from "../../data/ownSection";
import { rawBatch } from "../../db/batch";
import { codeTaken, deletePromoSql, insertPromoSql, promoSums, updatePromoSql } from "../../db/repos/content";
import { body, type AppEnv, type Ctx } from "../context";

const MAX_PROMOS = 200;

async function save(c: Ctx, id: string | null): Promise<Response> {
  const { db, source, tenant, now, tz } = c.var.ctx;
  const { validUntil: day, ...form } = await body(c, savePromoSchema);
  const [promos, { categories }] = await Promise.all([source.promos(tenant), source.rawCatalog(tenant)]);
  const before = id === null ? null : (promos.find((p) => p.id === id) ?? fail("NOT_FOUND"));
  if (!before && promos.length >= MAX_PROMOS) fail("VALIDATION", { fields: ["(root)"] });
  if (form.categoryId !== null && !categories.some((x) => x.id === form.categoryId)) fail("VALIDATION", { fields: ["categoryId"] });
  if (promos.some((p) => p.code === form.code && p.id !== id)) fail("VALIDATION", { fields: ["code"], reason: "taken" });
  // The code works to the end of its last day. An old code may keep its past date: it can still be edited or switched off.
  const kept = before?.validUntil != null && localDate(before.validUntil, tz) === day ? before.validUntil : null;
  const validUntil = day === null ? null : (kept ?? dayRangeUtc(day, tz).to - 1);
  if (validUntil !== null && kept === null && validUntil < now) fail("VALIDATION", { fields: ["validUntil"] });

  const row = { ...form, validUntil, id: before?.id ?? newId() };
  const shop = await ownSection(db, tenant, "promos", { now, tz });
  try {
    await rawBatch(db, before ? [updatePromoSql(shop.id, row)] : insertPromoSql(shop.id, row, now));
  } catch (e) {
    if (codeTaken(e)) fail("VALIDATION", { fields: ["code"], reason: "taken" });
    throw e;
  }
  return c.json({ id: row.id });
}

export const adminPromoRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { db, source, tenant, now, tz } = c.var.ctx;
    const [promos, sums] = await Promise.all([source.promos(tenant), promoSums(db, tenant.id)]);
    return c.json({
      promos: promos.map(
        ({ id, code, type, value, minTotal, categoryId, validUntil, maxUses, oncePerCustomer, active, usedCount }): AdminPromoDto => ({
          id, code, type, value, minTotal, categoryId, maxUses, oncePerCustomer, active,
          validUntil: validUntil === null ? null : localDate(validUntil, tz),
          expired: validUntil !== null && now > validUntil,
          used: usedCount,
          ordersTotal: sums.get(id) ?? 0,
        }),
      ),
    });
  })
  .post("/", (c) => save(c, null))
  .put("/:id", (c) => save(c, c.req.param("id")))
  .delete("/:id", async (c) => {
    const { db, source, tenant, now, tz } = c.var.ctx;
    const id = c.req.param("id");
    const promo = (await source.promos(tenant)).find((p) => p.id === id) ?? fail("NOT_FOUND");
    if (promo.usedCount > 0) fail("VALIDATION", { fields: ["used"] });
    const shop = await ownSection(db, tenant, "promos", { now, tz });
    const [r] = await rawBatch(db, [deletePromoSql(shop.id, id)]);
    if (r?.meta.changes !== 1) fail("VALIDATION", { fields: ["used"] });
    return c.json({ ok: true });
  });
