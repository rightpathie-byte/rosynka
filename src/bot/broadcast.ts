// Broadcasts (A-07, F-A8): 25 people per run, each in their own language; the cron goes on until everybody is reached.
import { InlineKeyboard } from "grammy";
import { staticImage } from "../../shared/constants";
import type { BroadcastForm, Lang } from "../../shared/types";
import { escapeHtml, t } from "../core/i18n";
import { fits, type Counter } from "../core/jobs/budget";
import { sendMessage, sendPhoto, type SendResult } from "../core/telegram/send";
import { MINUTE_MS } from "../core/time";
import type { Db } from "../db/client";
import { broadcastStep, claimRecipients, dueBroadcast, getBroadcast, nextRecipients, type Recipient } from "../db/repos/broadcasts";
import { getTenant } from "../db/repos/tenants";
import { getUser } from "../db/repos/users";
import { broadcastUrl, type Env } from "../env";
import { depsOf } from "./notify";

/** BC-01: so many people per run. */
export const BATCH = 25;
/** Kept for the end of the run and a few refusals. */
const RESERVE = 5;

export type Content = Pick<BroadcastForm, "textUk" | "textEn" | "image" | "button">;

/** What one person gets. No English text → the Ukrainian one (BC-03). */
export function newsMessage(env: Pick<Env, "PUBLIC_URL">, b: Content & { id: string }, lang: Lang): { text: string; photo: string | null; keyboard: InlineKeyboard } {
  const pick = (uk: string, en: string) => (lang === "en" && en ? en : uk);
  const keyboard = new InlineKeyboard();
  if (b.button) keyboard.webApp(pick(b.button.labelUk, b.button.labelEn), broadcastUrl(env, b.id, b.button.to)).row();
  return {
    text: escapeHtml(pick(b.textUk, b.textEn)),
    photo: b.image ? `${env.PUBLIC_URL.replace(/\/+$/, "")}${staticImage(b.image, 800)}` : null,
    keyboard: keyboard.text(t(lang, "btn.news_off"), "news:off"),
  };
}

export async function sendNews(env: Env, db: Db, b: Content & { id: string }, to: Pick<Recipient, "tgId" | "lang">): Promise<SendResult> {
  const m = newsMessage(env, b, to.lang);
  const options = { reply_markup: m.keyboard };
  return m.photo ? sendPhoto(depsOf(env, db), to.tgId, m.photo, m.text, options) : sendMessage(depsOf(env, db), to.tgId, m.text, options);
}

/** One step of one broadcast. `db` counts its own queries. */
export async function sendBroadcasts(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  if (!fits(counter, 12)) return;
  const due = await dueBroadcast(db, now);
  if (!due) return;
  const [b, tenant] = await Promise.all([getBroadcast(db, due.tenantId, due.id), getTenant(db, due.tenantId)]);
  if (!b || !tenant || b.status === "done") {
    return broadcastStep(db, due.tenantId, due.id, { sent: 0, failed: 0, cursor: b?.cursor ?? null, runAt: null, now });
  }
  // The demo's visitor is all the audience there is (BC-04).
  const people = tenant.mode === "demo" ? await visitor(db, b) : await nextRecipients(db, tenant.id, b.audience, b.cursor, BATCH);
  const step = { sent: 0, failed: 0, cursor: b.cursor, runAt: null as number | null, now };
  if (people.length > 0) {
    if (!(await claimRecipients(db, tenant.id, b, people.at(-1)!.id))) return;
    const content = { ...b, button: b.button ? (JSON.parse(b.button) as Content["button"]) : null };
    // A photo Telegram refuses means a second message without it.
    const cost = b.image ? 2 : 1;
    if (people.length === BATCH) step.runAt = now + MINUTE_MS;
    for (const p of people) {
      // What does not fit into the run waits a minute: the cursor goes back to the last person written to.
      if (!fits(counter, cost + RESERVE)) {
        step.runAt = now + MINUTE_MS;
        break;
      }
      counter.n += cost;
      const r = await sendNews(env, db, content, p);
      if (!r.ok && r.reason === "rate_limited") {
        step.runAt = now + Math.max(MINUTE_MS, r.retryAfterS * 1000);
        break;
      }
      if (r.ok) step.sent++;
      else step.failed++;
      step.cursor = p.id;
    }
  }
  await broadcastStep(db, tenant.id, b.id, step);
}

async function visitor(db: Db, b: { cursor: string | null; createdBy: number }): Promise<Recipient[]> {
  const user = b.cursor === null ? await getUser(db, b.createdBy) : null;
  return user ? [{ id: `tg${user.tgId}`, tgId: user.tgId, lang: user.lang }] : [];
}
