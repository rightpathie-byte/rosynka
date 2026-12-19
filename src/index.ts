// Worker entry: Hono routes for /bot, /api, /pay + the cron handler.
// Everything else (the Mini App) is served from static assets — see "assets" in wrangler.jsonc.
import { BotError, webhookCallback } from "grammy";
import { Hono } from "hono";
import { api } from "./api";
import { payWebhook } from "./api/payWebhook";
import { createBot } from "./bot";
import { clock } from "./core/clock";
import { safeEqual } from "./core/crypto";
import { ApiError, errorResponse } from "./core/http/errors";
import { logError } from "./core/log";
import { payReturnPage } from "./core/pay/returnPage";
import type { Env } from "./env";
import { runScheduled } from "./scheduler";

export const app = new Hono<{ Bindings: Env }>();

app.post("/bot/webhook", async (c) => {
  // Telegram sends the secret we gave it in setWebhook. Anything else is not Telegram.
  const secret = c.req.header("X-Telegram-Bot-Api-Secret-Token") ?? "";
  if (!c.env.WEBHOOK_SECRET || !safeEqual(secret, c.env.WEBHOOK_SECRET)) return c.text("unauthorized", 401);
  try {
    return await webhookCallback(createBot(c.env), "std/http")(c.req.raw);
  } catch (e) {
    // Logged, then 200: with an error status Telegram would resend the same update again and again and hold
    // back every update after it.
    if (e instanceof BotError) {
      const kind = Object.keys(e.ctx.update).find((k) => k !== "update_id");
      logError("bot", e.error, { kind, userId: e.ctx.from?.id });
    } else {
      logError("bot", e);
    }
    return c.text("ok");
  }
});

// The page the bank returns the buyer to (08-payments).
app.get("/pay/return", payReturnPage);
app.post("/pay/:provider/webhook", payWebhook);

// Mini App API (06-architecture §7).
app.route("/api", api);

// Anything else that reached the Worker code (e.g. GET /bot/webhook) — not found.
app.all("*", (c) => c.text("not found", 404));

app.onError((err, c) => {
  if (err instanceof ApiError) return errorResponse(err.code, err.details);
  logError("worker", err, { kind: `${c.req.method} ${new URL(c.req.url).pathname}` });
  return errorResponse("INTERNAL");
});

export default {
  fetch: (req, env, ctx) => app.fetch(req, env, ctx),
  // One cron `* * * * *` (docs/06-architecture.md §8.3).
  scheduled: (_event, env) => runScheduled(env, clock.now()),
} satisfies ExportedHandler<Env>;
