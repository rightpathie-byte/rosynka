// Banners of the shop's first screen (A-10, F-A11).
import { Hono } from "hono";
import { MAX_BANNERS } from "../../../shared/constants";
import { orderIdsSchema, saveBannerSchema } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { ownSection } from "../../data/ownSection";
import { rawBatch } from "../../db/batch";
import { deleteBannerSql, insertBannerSql, orderBannersSql, updateBannerSql } from "../../db/repos/content";
import { body, type AppEnv, type Ctx } from "../context";
import { bannerDto } from "../dto";
import { checkImage, checkLink } from "./links";

const own = async (c: Ctx): Promise<string> => {
  const { db, tenant, now, tz } = c.var.ctx;
  return (await ownSection(db, tenant, "banners", { now, tz })).id;
};

export const adminBannerRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { source, tenant } = c.var.ctx;
    return c.json({ banners: (await source.banners(tenant)).map(bannerDto), uploads: !!c.env.MEDIA_CHAT_ID });
  })
  .post("/", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const form = await body(c, saveBannerSchema);
    const list = await source.banners(tenant);
    if (list.length >= MAX_BANNERS) fail("VALIDATION", { fields: ["(root)"] });
    await checkLink(c.var.ctx, form.link);
    await checkImage(c.var.ctx, form.image);
    const id = newId();
    await rawBatch(db, insertBannerSql(await own(c), { ...form, id, sort: Math.max(0, ...list.map((b) => b.sort)) + 1 }));
    return c.json({ id });
  })
  .put("/order", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const { ids } = await body(c, orderIdsSchema);
    const known = new Set((await source.banners(tenant)).map((b) => b.id));
    if (known.size !== ids.length || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) fail("VERSION_CONFLICT");
    await rawBatch(db, [orderBannersSql(await own(c), ids)]);
    return c.json({ ok: true });
  })
  .put("/:id", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const form = await body(c, saveBannerSchema);
    const before = (await source.banners(tenant)).find((b) => b.id === c.req.param("id")) ?? fail("NOT_FOUND");
    if (form.link !== before.link) await checkLink(c.var.ctx, form.link);
    await checkImage(c.var.ctx, form.image, [before.image]);
    await rawBatch(db, [updateBannerSql(await own(c), { ...form, id: before.id })]);
    return c.json({ ok: true });
  })
  .delete("/:id", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const id = c.req.param("id");
    if (!(await source.banners(tenant)).some((b) => b.id === id)) fail("NOT_FOUND");
    await rawBatch(db, [deleteBannerSql(await own(c), id)]);
    return c.json({ ok: true });
  });
