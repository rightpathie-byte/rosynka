// Sends the queued messages about orders (B-10, A-01, JB-01…03): right after the request that made them, and from the
// cron whatever was left. Never throws: an order must not fail because of a message.
import { Api, InlineKeyboard } from "grammy";
import { t, type Lang } from "../core/i18n";
import { fits, type Counter } from "../core/jobs/budget";
import { logError } from "../core/log";
import { sendMessage, type SendDeps } from "../core/telegram/send";
import { MINUTE_MS } from "../core/time";
import type { Db } from "../db/client";
import { claimJob, dueMessages, messageData, orderMessages, putBack, type BuyerNews, type MessageData, type TeamNews } from "../db/repos/jobs";
import { setUser } from "../db/repos/users";
import type { ScheduledJob } from "../db/schema";
import { webAppUrl, type Env } from "../env";
import { buyerCard, teamCard } from "./cards";

/** JB-03: so many messages per cron run. */
export const MAX_MESSAGES = 16;
const MAX_ATTEMPTS = 5;
/** Subrequests of one message: claim, send, and perhaps «blocked» or «again later». */
const MESSAGE_COST = 3;

export const depsOf = (env: Env, db: Db): SendDeps => ({
  api: new Api(env.BOT_TOKEN, env.TELEGRAM_API_ROOT ? { apiRoot: env.TELEGRAM_API_ROOT } : undefined),
  onBlocked: (tgId) => setUser(db, tgId, { botBlocked: true }),
});

/** Nova Poshta's page of one parcel. */
export const trackingUrl = (ttn: string): string => `https://novaposhta.ua/tracking/?cargo_number=${encodeURIComponent(ttn)}`;

/** Under a message to the team: the order in the admin part, and «✅ Підтвердити» while it waits for that. */
export function teamButtons(env: Env, lang: Lang, orderId: string, confirm: boolean): InlineKeyboard {
  const kb = new InlineKeyboard().webApp(t(lang, "btn.adm_open"), webAppUrl(env, `/admin/orders/${orderId}`));
  return confirm ? kb.text(t(lang, "btn.adm_confirm"), `adm:confirm:${orderId}`) : kb;
}

function buttons(env: Env, lang: Lang, orderId: string, news: BuyerNews, ttn: string | null): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (news === "expired") return kb.webApp(t(lang, "order.checkout_again"), webAppUrl(env, "/cart"));
  if (news === "completed") kb.webApp(t(lang, "order.again_button"), webAppUrl(env, `/orders/${orderId}`)).row();
  if (news === "shipped" && ttn) kb.url(t(lang, "order.track"), trackingUrl(ttn)).row();
  return kb.webApp(t(lang, "order.open"), webAppUrl(env, `/orders/${orderId}`));
}

/** null = there is nobody or nothing to write about any more. */
function compose(env: Env, job: ScheduledJob, data: MessageData): { to: number; text: string; keyboard: InlineKeyboard } | null {
  const [orderId, news, member] = job.refId.split(":");
  const order = data.orders.find((o) => o.id === orderId);
  const tenant = data.tenants.find((x) => x.id === order?.tenantId);
  const user = data.users.find((u) => u.tgId === (job.kind === "adm_msg" ? Number(member) : order?.buyerTgId));
  if (!order || !tenant || !user || user.botBlocked) return null;
  const { lang, tgId: to } = user;
  if (job.kind === "adm_msg") {
    return { to, text: teamCard(order, tenant, lang, news as TeamNews), keyboard: teamButtons(env, lang, order.id, news === "new" && order.status === "new") };
  }
  const paid = data.payments.some((p) => p.orderId === order.id && (p.status === "success" || p.status === "reversed"));
  return { to, text: buyerCard(order, tenant, lang, env.DEFAULT_TIMEZONE, news as BuyerNews, paid), keyboard: buttons(env, lang, order.id, news as BuyerNews, order.ttn) };
}

async function send(env: Env, db: Db, jobs: readonly ScheduledJob[], now: number, counter: Counter): Promise<void> {
  if (jobs.length === 0) return;
  const parts = jobs.map((j) => j.refId.split(":"));
  const data = await messageData(db, [...new Set(parts.map((p) => p[0]!))], parts.flatMap((p) => (p[2] ? [Number(p[2])] : [])));
  const deps = depsOf(env, db);
  for (const job of jobs) {
    if (!fits(counter, MESSAGE_COST)) return;
    if (!(await claimJob(db, job))) continue;
    const m = compose(env, job, data);
    if (!m) continue;
    counter.n++;
    const r = await sendMessage(deps, m.to, m.text, { reply_markup: m.keyboard });
    if (r.ok || r.reason === "blocked") continue;
    // Only what Telegram has surely not delivered is sent again: after a broken connection nobody knows.
    const again = (r.reason === "rate_limited" || r.reason === "unavailable") && job.attempts + 1 < MAX_ATTEMPTS;
    const wait = r.reason === "rate_limited" ? r.retryAfterS * 1000 : MINUTE_MS * 2 ** job.attempts;
    await putBack(db, job, again ? now + wait : null);
  }
}

/** Messages of one order, at once. What fails here the cron repeats. */
export async function tellAbout(env: Env, db: Db, order: { id: string; tenantId: string }, now: number): Promise<void> {
  try {
    await send(env, db, await orderMessages(db, order.tenantId, order.id, now), now, { n: 0 });
  } catch (e) {
    logError("bot", e, { kind: "notify" });
  }
}

/** Cron. `db` counts its own queries. */
export const sendDueMessages = async (env: Env, db: Db, now: number, counter: Counter): Promise<void> => send(env, db, await dueMessages(db, now, MAX_MESSAGES), now, counter);
