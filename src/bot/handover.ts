// A person of the team takes over the chat (F-AI3): who is told what, and the way back to Mia.
import { InlineKeyboard } from "grammy";
import { parseSettings, type Lang } from "../../shared/types";
import { escapeHtml, t } from "../core/i18n";
import { fits, type Counter } from "../core/jobs/budget";
import { logError } from "../core/log";
import { sendMessage } from "../core/telegram/send";
import { DAY_MS, hm, utcToLocal } from "../core/time";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { addMessages, addMessagesSql, getDialog, linkMessages, moveDialog, readMessages, timeoutSql, dueTimeouts } from "../db/repos/mia";
import { getTenant, teamToNotify } from "../db/repos/tenants";
import type { AiDialog, Tenant, User } from "../db/schema";
import { webAppUrl, type Env } from "../env";
import { depsOf } from "./notify";

export interface TeamCtx {
  env: Env;
  db: Db;
  tenant: Tenant;
  now: number;
  tz: string;
}

/** MSG-HANDOVER: when an answer can be expected. */
export function handoverText({ tenant, now, tz }: Pick<TeamCtx, "tenant" | "now" | "tz">, lang: Lang, limit = false): string {
  const { from, to } = parseSettings(tenant.settings).managerHours;
  const { minute } = utcToLocal(now, tz);
  if (minute >= hm(from) && minute < hm(to)) return t(lang, limit ? "msg.ai_limit_shop.text" : "msg.handover.text");
  return t(lang, "msg.handover.closed", { next_open: t(lang, minute < hm(from) ? "day.today" : "day.tomorrow"), open_time: from });
}

const demoNote = (tenant: Pick<Tenant, "mode">, lang: Lang) => (tenant.mode === "demo" ? `\n${t(lang, "demo.manager")}` : "");

async function tellTeam({ env, db, tenant }: TeamCtx, dialogId: string, compose: (lang: Lang) => { text: string; keyboard?: InlineKeyboard }): Promise<void> {
  const deps = depsOf(env, db);
  const sent = await Promise.all(
    (await teamToNotify(db, tenant.id)).map(async ({ tgId, lang }) => {
      const m = compose(lang);
      const r = await sendMessage(deps, tgId, m.text + demoNote(tenant, lang), { reply_markup: m.keyboard });
      return r.ok ? [{ managerTgId: tgId, tgMessageId: r.messageId }] : [];
    }),
  );
  await linkMessages(db, tenant.id, dialogId, sent.flat());
}

/** The dialog goes to the team. The text for the buyer; null = it is there already. */
export async function handOver(ctx: TeamCtx, dialog: Pick<AiDialog, "id">, o: { lang: Lang; channel: "app" | "bot"; limit?: boolean }): Promise<string | null> {
  const { db, tenant, now } = ctx;
  if (!(await moveDialog(db, tenant.id, dialog.id, ["ai"], "waiting_human", { handoverAt: now, managerTgId: null }))) return null;
  const text = handoverText(ctx, o.lang, o.limit);
  await rawBatch(db, [...addMessagesSql(tenant.id, dialog.id, [{ role: "assistant", text, channel: o.channel }], now).sql, timeoutSql(tenant.id, dialog.id, now + DAY_MS, now)]);
  return text;
}

/** MSG-ADM-HANDOVER: the last words of the buyer and of Mia. Never throws: the buyer has already been answered. */
export async function tellHandover(ctx: TeamCtx, dialogId: string): Promise<void> {
  const { env, db, tenant } = ctx;
  try {
    const [dialog, messages] = await Promise.all([getDialog(db, tenant.id, dialogId), readMessages(db, tenant.id, dialogId, 12)]);
    if (!dialog) return;
    const said = messages.filter((m) => m.role === "user").slice(-3).map((m) => m.text.slice(0, 200));
    // The very last one is the handover itself.
    const mia = messages.slice(0, -1).filter((m) => m.role === "assistant").at(-1)?.text.slice(0, 200);
    await tellTeam(ctx, dialogId, (lang) => ({
      text: [
        t(lang, "msg.adm_handover.title"),
        t(lang, "adm.handover.quote", { customer_name: dialog.name, lang: dialog.lang.toUpperCase(), last_customer_messages: said.join("\n") || "—" }),
        ...(mia ? [t(lang, "adm.handover.mia", { ai_summary: mia })] : []),
        t(lang, "adm.handover.hint"),
      ].join("\n"),
      keyboard: new InlineKeyboard().webApp(t(lang, "btn.dialog"), webAppUrl(env, `/admin/dialogs/${dialogId}`)).text(t(lang, "btn.release"), `ai:release:${dialogId}`),
    }));
  } catch (e) {
    logError("bot", e, { kind: "handover" });
  }
}

/** MSG-ADM-RELAY: the buyer writes while the team has the chat (E-23). To the manager who answers, or to everybody. */
export async function relay(ctx: TeamCtx, dialog: Pick<AiDialog, "id" | "managerTgId">, customerName: string, text: string): Promise<void> {
  const { env, db, tenant } = ctx;
  try {
    const compose = (lang: Lang) => ({ text: t(lang, "msg.adm_relay.text", { customer_name: customerName, text }) });
    const one = dialog.managerTgId === null ? undefined : (await teamToNotify(db, tenant.id)).find((m) => m.tgId === dialog.managerTgId);
    if (!one) return await tellTeam(ctx, dialog.id, compose);
    const r = await sendMessage(depsOf(env, db), one.tgId, compose(one.lang).text + demoNote(tenant, one.lang));
    if (r.ok) await linkMessages(db, tenant.id, dialog.id, [{ managerTgId: one.tgId, tgMessageId: r.messageId }]);
  } catch (e) {
    logError("bot", e, { kind: "relay" });
  }
}

/** A manager answers, in Telegram or in the admin part. false = the buyer has blocked the bot; they still see it in the app. */
export async function managerReply(ctx: TeamCtx, dialogId: string, manager: Pick<User, "tgId" | "firstName">, text: string): Promise<"sent" | "app_only" | null> {
  const { env, db, tenant, now } = ctx;
  const dialog = await getDialog(db, tenant.id, dialogId);
  if (!dialog) return null;
  const joined = dialog.status !== "human" || dialog.managerTgId !== manager.tgId;
  // Kept as plain text for the app; t() would escape the names for Telegram's HTML.
  const hello = t(dialog.lang, "msg.human_joined.text")
    .replace("{manager_name}", () => manager.firstName)
    .replace("{shop_name}", () => tenant.name);
  await rawBatch(db, [
    ...addMessagesSql(tenant.id, dialogId, [...(joined ? [{ role: "system" as const, text: hello, channel: "bot" as const }] : []), { role: "manager", text, channel: "bot" }], now, { status: "human", handoverAt: now, managerTgId: manager.tgId }).sql,
    timeoutSql(tenant.id, dialogId, now + DAY_MS, now),
  ]);
  const deps = depsOf(env, db);
  if (joined) await sendMessage(deps, dialog.tgId, escapeHtml(hello));
  const r = await sendMessage(deps, dialog.tgId, t(dialog.lang, "chat.manager", { text }));
  return r.ok ? "sent" : "app_only";
}

/** Cron (AI-07): chats no manager has answered in for 24 h. */
export async function endLateHandovers(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  if (!fits(counter, 12)) return;
  for (const job of await dueTimeouts(db, now, 3)) {
    if (!fits(counter, 9)) return;
    const tenant = await getTenant(db, job.tenantId);
    // One that is with Mia already only closes the job.
    if (!tenant || !(await release({ env, db, tenant, now, tz: env.DEFAULT_TIMEZONE }, job.refId, true))) await rawBatch(db, [timeoutSql(job.tenantId, job.refId, null, now)]);
    counter.n++;
  }
}

/** «Повернути Мії» (`late`: nobody came in 24 h, E-12). false = Mia had it already. */
export async function release(ctx: TeamCtx, dialogId: string, late = false): Promise<boolean> {
  const { env, db, tenant, now } = ctx;
  const dialog = await getDialog(db, tenant.id, dialogId);
  if (!dialog || !(await moveDialog(db, tenant.id, dialogId, ["waiting_human", "human"], "ai", { handoverAt: null, managerTgId: null }))) return false;
  // A manager who has answered everything leaves without a word after a day; one who has not owes an apology.
  const quiet = late && (await readMessages(db, tenant.id, dialogId, 1))[0]?.role === "manager";
  if (!quiet) {
    const text = t(dialog.lang, late ? "ai.back_late" : "msg.back_to_ai.text");
    await addMessages(db, tenant.id, dialogId, [{ role: "assistant", text, channel: "bot" }], now);
    await sendMessage(depsOf(env, db), dialog.tgId, text);
  }
  await rawBatch(db, [timeoutSql(tenant.id, dialogId, null, now)]);
  return true;
}
