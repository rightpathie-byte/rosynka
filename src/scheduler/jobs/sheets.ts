// A-09: changed orders → the shop's spreadsheet. A failure of Google never touches an order.
import { fits, type Counter } from "../../core/jobs/budget";
import { logError } from "../../core/log";
import { serviceAccount, upsertRows } from "../../core/sheets/client";
import type { Db } from "../../db/client";
import { finishSync, leaseSync, retrySync, reviveSync, syncOrders } from "../../db/repos/sheets";
import type { ScheduledJob } from "../../db/schema";
import type { Env } from "../../env";
import { sheetOf, sheetRow } from "../../shop/sheetRow";

const PER_RUN = 16;
/** Token, read, a new tab with its header, update, append — and what is written about it in our database. */
const GOOGLE_CALLS = 9;
const SHEET_COST = GOOGLE_CALLS + 2;

export async function syncSheets(env: Env, db: Db, now: number, counter: Counter): Promise<void> {
  if (!serviceAccount(env) || !fits(counter, SHEET_COST + 3)) return;
  const jobs = await leaseSync(db, now, PER_RUN);
  if (jobs.length === 0) return;
  const found = await syncOrders(db, jobs.map((j) => j.refId));
  const gone: ScheduledJob[] = [];
  const files = new Map<string, { job: ScheduledJob; order: (typeof found)[number] }[]>();
  for (const job of jobs) {
    const order = found.find((o) => o.id === job.refId);
    const id = order?.tenant.sheetsId;
    // The order went with its sandbox, or the export is off.
    if (!order || !id) gone.push(job);
    else files.set(id, [...(files.get(id) ?? []), { job, order }]);
  }
  await finishSync(db, gone);
  for (const [id, list] of files) {
    // What does not fit is still leased and goes in five minutes.
    if (!fits(counter, SHEET_COST)) return;
    const mine = list.map((x) => x.job);
    try {
      counter.n += GOOGLE_CALLS;
      await upsertRows(env, now, id, sheetOf(list[0]!.order.tenant.mode === "demo"), list.map(({ order }) => sheetRow(order, env.DEFAULT_TIMEZONE, order.tenant.mode === "demo")));
    } catch (e) {
      logError("cron", e, { kind: "sheets_sync", attempt: Math.max(...mine.map((j) => j.attempts)) + 1 });
      await retrySync(db, mine, now);
      continue;
    }
    await finishSync(db, mine);
    if (mine.some((j) => j.attempts > 0)) await reviveSync(db, [...new Set(mine.map((j) => j.tenantId))], now);
  }
}
