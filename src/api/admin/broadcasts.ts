// Broadcasts (A-07, F-A8).
import { Hono } from "hono";
import { AUDIENCES, type Audience } from "../../../shared/constants";
import { broadcastSchema, type BroadcastForm, type BroadcastsDto } from "../../../shared/types";
import { fail } from "../../core/http/errors";
import { newId } from "../../core/ids";
import { countingD1 } from "../../core/jobs/budget";
import { DAY_MINUTES, MINUTE_MS } from "../../core/time";
import { getDb } from "../../db/client";
import { addBroadcast, countAudiences, listBroadcasts } from "../../db/repos/broadcasts";
import { sendBroadcasts, sendNews } from "../../bot/broadcast";
import { afterwards, body, type ApiCtx, type AppEnv, type Ctx } from "../context";
import { checkImage, checkLink } from "./links";

/** Not more often than once a day (02-prd §4). */
export const INTERVAL_MS = DAY_MINUTES * MINUTE_MS;

const people = async ({ db, tenant }: ApiCtx): Promise<Record<Audience, number>> =>
  tenant.mode === "demo" ? (Object.fromEntries(AUDIENCES.map((a) => [a, 1])) as Record<Audience, number>) : countAudiences(db, tenant.id);

async function formOf(c: Ctx): Promise<BroadcastForm> {
  const form = await body(c, broadcastSchema);
  if (form.button) await checkLink(c.var.ctx, form.button.to);
  if (form.image) await checkImage(c.var.ctx, form.image);
  return { ...form, image: form.image || null };
}

export const adminBroadcastRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const { db, tenant, now } = c.var.ctx;
    const [list, n] = await Promise.all([listBroadcasts(db, tenant.id), people(c.var.ctx)]);
    const next = (list[0]?.createdAt ?? 0) + INTERVAL_MS;
    return c.json({
      broadcasts: list.map(({ id, textUk, audience, status, total, sent, failed, clicks, createdAt }) => ({ id, textUk, audience, status, total, sent, failed, clicks, createdAt })),
      people: n,
      nextAt: next > now ? next : null,
      demo: tenant.mode === "demo",
      uploads: !!c.env.MEDIA_CHAT_ID,
    } satisfies BroadcastsDto);
  })
  .post("/preview", async (c) => {
    const { db, user } = c.var.ctx;
    const r = await sendNews(c.env, db, { ...(await formOf(c)), id: "test" }, user);
    return c.json({ sent: r.ok });
  })
  .post("/", async (c) => {
    const { db, tenant, user, now } = c.var.ctx;
    const { button, ...form } = await formOf(c);
    const total = (await people(c.var.ctx))[form.audience];
    if (total === 0) fail("VALIDATION", { fields: ["audience"] });
    const id = newId();
    const added = await addBroadcast(db, tenant.id, { ...form, id, button: button && JSON.stringify(button), total, createdBy: user.tgId }, { now, after: now - INTERVAL_MS });
    if (!added) {
      const last = (await listBroadcasts(db, tenant.id, 1))[0];
      fail("BROADCAST_TOO_SOON", { after: (last?.createdAt ?? now) + INTERVAL_MS });
    }
    // The first people at once, the rest every minute by the cron.
    const counter = { n: 10 };
    await afterwards(c, sendBroadcasts(c.env, getDb(countingD1(c.env.DB, counter)), now, counter));
    return c.json({ id });
  });
