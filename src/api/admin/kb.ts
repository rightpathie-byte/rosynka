// Mia's knowledge base (A-05, F-A6). The owner's.
import { Hono } from "hono";
import { MAX_KB } from "../../../shared/constants";
import { saveKbSchema, testKbSchema, type AdminKbDto } from "../../../shared/types";
import { tryAnswer } from "../../ai/talk";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { ownSection } from "../../data/ownSection";
import { rawBatch } from "../../db/batch";
import { deleteKbSql, insertKbSql, updateKbSql } from "../../db/repos/content";
import { putOverride } from "../../db/repos/demo";
import { isSynthetic } from "../../shop/demo/synthetic";
import { forgetUnknown } from "../../db/repos/mia";
import { cardDto } from "../dto";
import { body, type AppEnv, type Ctx } from "../context";

const own = async (c: Ctx): Promise<string> => {
  const { db, tenant, now, tz } = c.var.ctx;
  return (await ownSection(db, tenant, "kb", { now, tz })).id;
};

export const adminKbRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { source, tenant } = c.var.ctx;
    return c.json({ articles: await source.kb(tenant) } satisfies AdminKbDto);
  })
  .post("/", async (c) => {
    const { db, source, tenant, now } = c.var.ctx;
    const { version: _, answers, ...form } = await body(c, saveKbSchema);
    if ((await source.kb(tenant)).length >= MAX_KB) fail("VALIDATION", { fields: ["(root)"] });
    const id = newId();
    await rawBatch(db, insertKbSql(await own(c), { ...form, id, updatedAt: now, version: 1 }));
    // Written as the answer to a question Mia did not know: it leaves the list.
    if (answers && isSynthetic(answers)) await putOverride(db, tenant.id, answers, { version: 2 }, 1, now);
    else if (answers) await forgetUnknown(db, tenant.id, answers);
    return c.json({ id });
  })
  .post("/test", async (c) => {
    const { source, tenant, now } = c.var.ctx;
    const { question, draft } = await body(c, testKbSchema);
    const r = await tryAnswer({ ...c.var.ctx, env: c.env }, question, draft && { ...draft, id: draft.id ?? "draft", updatedAt: now, version: 1 });
    if (r === "limit") fail("AI_LIMIT_SHOP");
    if (r === "failed") fail("AI_UNAVAILABLE");
    const { products } = r.picks.length > 0 ? await source.catalog(tenant, r.picks.map((p) => p.variantId)) : { products: [] };
    return c.json({ text: r.text, products: products.map(cardDto) });
  })
  .put("/:id", async (c) => {
    const { db, source, tenant, now } = c.var.ctx;
    const { version, answers: _, ...form } = await body(c, saveKbSchema);
    const id = c.req.param("id");
    if (!(await source.kb(tenant)).some((a) => a.id === id)) fail("NOT_FOUND");
    const [r] = await rawBatch(db, [updateKbSql(await own(c), { ...form, id, updatedAt: now, version: version ?? 1 })]);
    if (r?.meta.changes !== 1) fail("VERSION_CONFLICT");
    return c.json({ ok: true });
  })
  .delete("/:id", async (c) => {
    const { db, source, tenant } = c.var.ctx;
    const id = c.req.param("id");
    if (!(await source.kb(tenant)).some((a) => a.id === id)) fail("NOT_FOUND");
    await rawBatch(db, [deleteKbSql(await own(c), id)]);
    return c.json({ ok: true });
  });
