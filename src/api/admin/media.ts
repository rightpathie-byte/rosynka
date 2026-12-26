// POST /api/admin/media: one photo in four sizes, already made small by the phone → { src } (06-architecture §9).
import { Hono } from "hono";
import { MEDIA_WIDTHS } from "../../../shared/constants";
import { demoDayOf } from "../../core/demo/day";
import { MAX_DEMO_UPLOADS } from "../../core/demo/budget";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { imageType, storeFile } from "../../core/media/telegramStore";
import { localToUtc } from "../../core/time";
import { addMedia, uploadsSince } from "../../db/repos/media";
import type { AppEnv } from "../context";

/** All four together; the Mini App sends about 0.6 MB. */
const MAX_BODY = 4 * 1024 * 1024;

export const adminMediaRoutes = new Hono<AppEnv>().post("/", async (c) => {
  const { db, tenant, now, tz } = c.var.ctx;
  const { MEDIA_CHAT_ID: chatId, BOT_TOKEN: token, TELEGRAM_API_ROOT: apiRoot } = c.env;
  if (!chatId) fail("NOT_FOUND");
  if (Number(c.req.header("Content-Length") ?? 0) > MAX_BODY) fail("VALIDATION", { fields: ["size"] });
  // The demo's visitors share one channel. The day is the demo's: it starts at 04:00.
  if (tenant.mode === "demo" && (await uploadsSince(db, tenant.id, localToUtc(demoDayOf(now, tz), 4 * 60, tz))) >= MAX_DEMO_UPLOADS) fail("DEMO_LIMIT");

  const form = await c.req.formData().catch(() => fail("VALIDATION", { fields: ["(root)"] }));
  const side = (name: string) => {
    const n = Number(form.get(name));
    return Number.isInteger(n) && n > 0 && n <= 1600 ? n : fail("VALIDATION", { fields: [name] });
  };
  const [w, h] = [side("w"), side("h")];
  const files = MEDIA_WIDTHS.map((width) => {
    const file = form.get(String(width));
    return typeof file === "object" && file !== null && file.size > 0 ? file : fail("VALIDATION", { fields: [String(width)] });
  });
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_BODY) fail("VALIDATION", { fields: ["size"] });
  const types = await Promise.all(files.map(async (f) => imageType(new Uint8Array(await f.slice(0, 12).arrayBuffer()))));
  const type = types[0];
  if (!type || types.some((t) => t !== type)) fail("VALIDATION", { fields: ["type"] });

  const id = newId();
  const ext = type === "image/webp" ? "webp" : "jpg";
  const ids = await Promise.all(files.map((f, i) => storeFile({ token, chatId, apiRoot }, f, `${id}-${MEDIA_WIDTHS[i]}.${ext}`)));
  await addMedia(db, tenant.id, { id, files: JSON.stringify(Object.fromEntries(MEDIA_WIDTHS.map((width, i) => [width, ids[i]]))), type, w, h, createdAt: now });
  return c.json({ src: `tg:${id}` });
});
