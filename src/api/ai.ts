// Mia in the Mini App (AI-01, 06-architecture §7.2): the chat, its history, «Покликати менеджера».
import { Hono } from "hono";
import { chatSchema, handoverSchema, type MiaDialogDto, type MiaMessageDto, type MiaPick } from "../../shared/types";
import { questionsLeft, talk } from "../ai/talk";
import { handOver, relay, tellHandover, type TeamCtx } from "../bot/handover";
import { fail } from "../core/http/errors";
import { rateLimit } from "../core/http/rateLimit";
import { logError } from "../core/log";
import { MINUTE_MS } from "../core/time";
import { addMessages, findDialog, openDialog, readMessages, type AiMessageRow } from "../db/repos/mia";
import { afterwards, body, customerOf, makeCustomer, type ApiCtx, type AppEnv, type Ctx } from "./context";
import { cardDto } from "./dto";

const HISTORY = 50;
/** Longer than this nobody waits for an answer. */
const PATIENCE_MS = 0.75 * MINUTE_MS;

export const messageDto = (m: AiMessageRow): MiaMessageDto => ({ id: m.id, role: m.role, text: m.text, picks: m.productIds ? (JSON.parse(m.productIds) as MiaPick[]) : [], at: m.createdAt });

/** Cards of these products as they are NOW (AI-04); a hidden one is gone. */
async function cards({ source, tenant }: ApiCtx, picks: readonly MiaPick[]) {
  if (picks.length === 0) return [];
  const { products } = await source.catalog(tenant, [...new Set(picks.map((p) => p.variantId))]);
  return products.filter((p) => p.visible).map(cardDto);
}

const teamCtx = (c: Ctx): TeamCtx => ({ env: c.env, ...c.var.ctx });

export const aiRoutes = new Hono<AppEnv>()
  .get("/ai/dialog", async (c) => {
    const ctx = c.var.ctx;
    const { db, tenant } = ctx;
    const customer = await customerOf(ctx);
    const [dialog, left] = await Promise.all([customer && findDialog(db, tenant.id, customer.id), questionsLeft(ctx, customer)]);
    const messages = dialog ? (await readMessages(db, tenant.id, dialog.id, HISTORY)).map(messageDto) : [];
    return c.json({ status: dialog?.status ?? "ai", messages, products: await cards(ctx, messages.flatMap((m) => m.picks)), left } satisfies MiaDialogDto);
  })

  .post("/ai/handover", async (c) => {
    const ctx = c.var.ctx;
    const { question } = await body(c, handoverSchema);
    const dialog = await openDialog(ctx.db, ctx.tenant.id, (await makeCustomer(ctx)).id, ctx.now);
    if (question) await addMessages(ctx.db, ctx.tenant.id, dialog.id, [{ role: "user", text: question, channel: "app" }], ctx.now);
    const text = await handOver(teamCtx(c), dialog, { lang: ctx.user.lang, channel: "app" });
    if (text !== null) await afterwards(c, tellHandover(teamCtx(c), dialog.id));
    return c.json({ text });
  })

  .post("/ai/chat", rateLimit<AppEnv>("ai", (c) => c.var.ctx.user.tgId), async (c) => {
    const ctx = c.var.ctx;
    const { text, context } = await body(c, chatSchema);
    const customer = await makeCustomer(ctx);
    // Before the stream starts: an ordinary error with a status.
    if ((await questionsLeft(ctx, customer)) === 0) {
      const dialog = await findDialog(ctx.db, ctx.tenant.id, customer.id);
      if (!dialog || dialog.status === "ai") fail("AI_LIMIT_USER");
    }
    const encoder = new TextEncoder();
    // In an object: the type checker does not see what the stream's callbacks change.
    const to: { out: ReadableStreamDefaultController<Uint8Array> | null } = { out: null };
    const send = (event: string, data: unknown) => {
      try {
        to.out?.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      } catch {
        to.out = null; // the buyer has closed the app; the answer is still finished and kept
      }
    };
    const stream = new ReadableStream<Uint8Array>({ start: (controller) => void (to.out = controller), cancel: () => void (to.out = null) });

    const work = (async () => {
      try {
        const r = await talk({ ...ctx, env: c.env, customer }, { text, context, channel: "app", signal: AbortSignal.timeout(PATIENCE_MS) }, {
          searching: () => send("status", { status: "searching" }),
          delta: (piece) => send("delta", { text: piece }),
          replace: (whole) => send("replace", { text: whole }),
        });
        const team = teamCtx(c);
        if (r.kind === "limit") send("error", { code: "AI_LIMIT_USER" });
        else if (r.kind === "failed") send("error", { code: "AI_UNAVAILABLE" });
        else if (r.kind === "human") {
          send("done", { status: r.dialog.status });
          await relay(team, r.dialog, ctx.user.firstName, r.text);
        } else if (r.kind === "handover") {
          const said = await handOver(team, r.dialog, { lang: ctx.user.lang, channel: "app", limit: r.reason === "limit" });
          send("handover", { text: said, left: r.left });
          send("done", { status: "waiting_human" });
          if (said !== null) await tellHandover(team, r.dialog.id);
        } else {
          if (r.picks.length > 0) send("products", { products: await cards(ctx, r.picks), picks: r.picks });
          send("done", { status: "ai", messageId: r.id, left: r.left, answer: r.status });
        }
      } catch (e) {
        logError("ai", e, { userId: ctx.user.tgId });
        send("error", { code: "AI_UNAVAILABLE" });
      } finally {
        try {
          to.out?.close();
        } catch {
          /* closed by the buyer */
        }
      }
    })();
    await afterwards(c, work);
    return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Content-Type-Options": "nosniff" } });
  });

