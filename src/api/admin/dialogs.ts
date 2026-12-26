// Chats with Mia for the team (A-06, F-A7).
import { Hono } from "hono";
import { replySchema, type AdminDialogDto, type AdminDialogRow } from "../../../shared/types";
import { managerReply, release, type TeamCtx } from "../../bot/handover";
import { fail } from "../../core/http/errors";
import { readDemoOverrides } from "../../db/repos/demo";
import { demoDialogs, demoMessages, demoUnknown } from "../../shop/demo/dialogs";
import { isSynthetic } from "../../shop/demo/synthetic";
import { demoDayStart } from "../../core/demo/day";
import { getDialog, readMessages, topUnknown } from "../../db/repos/mia";
import { messageDto } from "../ai";
import { body, type AppEnv, type Ctx } from "../context";
import { cardDto } from "../dto";

const TABS = ["handover", "all"] as const;
const team = (c: Ctx): TeamCtx => ({ env: c.env, ...c.var.ctx });

export const adminDialogRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { source, tenant } = c.var.ctx;
    const tab = TABS.find((x) => x === (c.req.query("tab") ?? "handover")) ?? fail("VALIDATION", { fields: ["tab"] });
    const list = await source.dialogsForAdmin(tenant, { tab });
    return c.json({ dialogs: list.map((d): AdminDialogRow => ({ id: d.id, name: d.customerName, status: d.status, lastText: d.lastText, lastAt: d.lastAt })) });
  })
  .get("/unknown", async (c) => {
    const { db, tenant, role, now, tz } = c.var.ctx;
    if (role !== "owner") fail("OWNER_ONLY");
    const own = await topUnknown(db, tenant.id);
    if (tenant.mode !== "demo") return c.json({ questions: own });
    const examples = demoUnknown(demoDayStart(now, tz));
    const answered = await readDemoOverrides(db, tenant.id, examples.map((q) => q.key));
    return c.json({ questions: [...own, ...examples.filter((q) => !answered.has(q.key))] });
  })
  .get("/:id", async (c) => {
    const { db, source, tenant, now, tz } = c.var.ctx;
    const example = tenant.mode === "demo" && isSynthetic(c.req.param("id")) ? demoDialogs(tenant, demoDayStart(now, tz)).find((x) => x.id === c.req.param("id")) : undefined;
    if (example) {
      const { products } = await source.catalog(tenant);
      const { lang, messages: rows } = demoMessages(tenant, example.id, demoDayStart(now, tz), products)!;
      const messages = rows.map(messageDto);
      const shown = new Set(messages.flatMap((m) => m.picks.map((p) => p.productId)));
      return c.json({ dialog: { id: example.id, name: example.customerName, username: null, lang, status: "ai", messages, products: products.filter((p) => shown.has(p.id)).map(cardDto), example: true } satisfies AdminDialogDto });
    }
    const d = (await getDialog(db, tenant.id, c.req.param("id"))) ?? fail("NOT_FOUND");
    const messages = (await readMessages(db, tenant.id, d.id, 100)).map(messageDto);
    const ids = [...new Set(messages.flatMap((m) => m.picks.map((p) => p.variantId)))];
    const products = ids.length > 0 ? (await source.catalog(tenant, ids)).products.map(cardDto) : [];
    return c.json({ dialog: { id: d.id, name: d.name, username: d.username, lang: d.lang, status: d.status, messages, products, example: false } satisfies AdminDialogDto });
  })
  .post("/:id/reply", async (c) => {
    const { text } = await body(c, replySchema);
    const r = await managerReply(team(c), c.req.param("id"), c.var.ctx.user, text);
    return r === null ? fail("NOT_FOUND") : c.json({ delivered: r === "sent" });
  })
  .post("/:id/release", async (c) => c.json({ released: await release(team(c), c.req.param("id")) }));
