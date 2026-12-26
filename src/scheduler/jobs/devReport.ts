// Yesterday in numbers, to the developer, from 09:00 Kyiv time, once a day (09-quality §5).
import { d1Usage, D1_ROWS_READ, D1_ROWS_WRITTEN } from "../../core/cloudflare";
import { formatCount, formatDate, formatPrice } from "../../core/format";
import { t } from "../../core/i18n";
import { fits, type Counter } from "../../core/jobs/budget";
import { logError } from "../../core/log";
import { sendMessage } from "../../core/telegram/send";
import { addDays, dayRangeUtc, localDate, utcToLocal } from "../../core/time";
import { DAILY_NEURONS } from "../../ai/provider";
import { depsOf } from "../../bot/notify";
import type { Db } from "../../db/client";
import { claimReport, dayTotals, releaseReport } from "../../db/repos/daily";
import { spentIn } from "../../db/repos/mia";
import type { Env } from "../../env";

const REPORT_MINUTE = 9 * 60;
const REPORT_COST = 7;
/** The developer reads Ukrainian. */
const LANG = "uk";

const pct = (n: number, max: number) => Math.round((n / max) * 100);

async function reportText(env: Env, db: Db, day: string, now: number): Promise<string> {
  const range = dayRangeUtc(day, env.DEFAULT_TIMEZONE);
  const utcDay = addDays(localDate(now, "UTC"), -1);
  const [n, usage, neurons] = await Promise.all([dayTotals(db, day, utcDay, range), d1Usage(env, utcDay), spentIn(db, utcDay)]);
  const d1 =
    usage === "off"
      ? t(LANG, "report.d1_off")
      : usage === null
        ? t(LANG, "report.d1_fail")
        : t(LANG, "report.d1", { written: formatCount(usage.written, LANG), written_pct: pct(usage.written, D1_ROWS_WRITTEN), read: formatCount(usage.read, LANG), read_pct: pct(usage.read, D1_ROWS_READ) });
  return [
    `<b>${t(LANG, "report.title", { date: formatDate(range.from, env.DEFAULT_TIMEZONE, LANG) })}</b>`,
    ...(env.MODE === "demo" ? [t(LANG, "report.sandboxes", { n: n.sandboxes })] : []),
    t(LANG, "report.orders", { n: n.orders }),
    t(LANG, "report.payments", { n: n.payments, amount: formatPrice(n.paid, LANG) }),
    t(LANG, "report.mia", { n: n.questions, handed: n.handed, unknown: n.unknown }),
    ...((env.AI_PROVIDER || "workers-ai") === "workers-ai" ? [t(LANG, "report.neurons", { n: formatCount(neurons, LANG), pct: pct(neurons, DAILY_NEURONS) })] : []),
    d1,
    t(LANG, "report.errors", { n: n.errors }),
  ].join("\n");
}

export const reportDay = (env: Pick<Env, "DEFAULT_TIMEZONE" | "DEV_TELEGRAM_ID">, now: number): string | null => {
  if (!/^\d{4,15}$/.test(env.DEV_TELEGRAM_ID?.trim() ?? "")) return null;
  const local = utcToLocal(now, env.DEFAULT_TIMEZONE);
  return local.minute >= REPORT_MINUTE ? addDays(local.date, -1) : null;
};

export async function devReport(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  const day = reportDay(env, now);
  if (!day || !fits(counter, REPORT_COST) || !(await claimReport(db, day))) return;
  try {
    counter.n += 2; // Cloudflare and Telegram
    const r = await sendMessage(depsOf(env, db), Number(env.DEV_TELEGRAM_ID), await reportText(env, db, day, now));
    if (!r.ok && (r.reason === "rate_limited" || r.reason === "unavailable")) await releaseReport(db, day);
  } catch (e) {
    logError("cron", e, { kind: "devReport" });
    await releaseReport(db, day);
  }
}
