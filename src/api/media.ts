// GET /media/tg/<id>-<width>: a photo from the private channel. Only what was uploaded through the admin part can be
// asked for (AC-10): the address has our own id, and a file of any chat with the bot has none.
import type { Context } from "hono";
import { loadFile } from "../core/media/telegramStore";
import { logError } from "../core/log";
import { getDb } from "../db/client";
import { findMedia } from "../db/repos/media";
import type { Env } from "../env";

const missing = () => new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** On workers.dev the cache does nothing, there the phone's own one works; with a domain of its own the shop gets both. */
const edgeCache = (): Cache | null => (typeof caches === "undefined" ? null : (caches as unknown as { default?: Cache }).default ?? null);

export async function mediaFile(c: Context<{ Bindings: Env }>): Promise<Response> {
  const m = /^([0-9a-f-]{36})-(1600|800|400|160)$/.exec(c.req.param("file") ?? "");
  if (!m) return missing();
  const cache = edgeCache();
  const key = new Request(new URL(c.req.url).toString());
  const kept = await cache?.match(key);
  if (kept) return kept;
  try {
    const row = await findMedia(getDb(c.env.DB), m[1]!);
    const fileId = row && (JSON.parse(row.files) as Record<string, string>)[m[2]!];
    if (!row || !fileId) return missing();
    const body = await loadFile({ token: c.env.BOT_TOKEN, apiRoot: c.env.TELEGRAM_API_ROOT }, fileId);
    if (!body) return missing();
    const res = new Response(body, { headers: { "Content-Type": row.type, "Cache-Control": "public, max-age=2592000, immutable", "X-Content-Type-Options": "nosniff" } });
    if (cache) c.executionCtx.waitUntil(cache.put(key, res.clone()));
    return res;
  } catch (e) {
    logError("media", e);
    return new Response("unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
