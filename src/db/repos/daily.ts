// The developer's daily report: counters and yesterday's totals of the whole deployment. Only numbers leave this
// file, never anyone's data.
import { sql } from "drizzle-orm";
import type { TimeRange } from "../../data/types";
import { rawBatch } from "../batch";
import type { Db } from "../client";

const REPORTED = "reported";
const ERRORS = "errors";

export async function addErrors(db: Db, day: string, n: number): Promise<void> {
  await rawBatch(db, [sql`insert into daily_stats (day, key, value) values (${day}, ${ERRORS}, ${n}) on conflict (day, key) do update set value = value + excluded.value`]);
}

/** true = this run sends the report about `day`; false = it has been sent. */
export async function claimReport(db: Db, day: string): Promise<boolean> {
  const [r] = await rawBatch(db, [sql`insert into daily_stats (day, key, value) values (${day}, ${REPORTED}, 1) on conflict (day, key) do nothing`]);
  return r?.meta.changes === 1;
}

/** Telegram did not take it: the next run tries again. */
export async function releaseReport(db: Db, day: string): Promise<void> {
  await rawBatch(db, [sql`delete from daily_stats where day = ${day} and key = ${REPORTED}`]);
}

export interface DayTotals {
  sandboxes: number;
  orders: number;
  payments: number;
  paid: number;
  questions: number;
  handed: number;
  unknown: number;
  errors: number;
}

/** `utcDay` — the day Mia's allowance is counted by. */
export async function dayTotals(db: Db, day: string, utcDay: string, { from, to }: TimeRange): Promise<DayTotals> {
  const [r] = await rawBatch(db, [
    sql`select
      (select count(*) from tenants where mode = 'demo' and last_active_at >= ${from} and created_at >= ${from} and created_at < ${to}) as sandboxes,
      (select count(*) from orders where created_at >= ${from} and created_at < ${to}) as orders,
      (select count(*) from payments where status in ('success', 'reversed') and created_at >= ${from} and created_at < ${to}) as payments,
      (select coalesce(sum(amount), 0) from payments where status in ('success', 'reversed') and created_at >= ${from} and created_at < ${to}) as paid,
      (select coalesce(sum(count), 0) from ai_usage where day = ${utcDay} and customer_id = '*') as questions,
      (select count(*) from ai_dialogs where handover_at >= ${from} and handover_at < ${to}) as handed,
      (select count(*) from ai_unknown where last_at >= ${from} and last_at < ${to}) as unknown,
      (select coalesce(sum(value), 0) from daily_stats where day = ${day} and key = ${ERRORS}) as errors`,
  ]);
  return (r?.results as unknown as DayTotals[])[0]!;
}
