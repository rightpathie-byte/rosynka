// The queue of the spreadsheet (A-09): one job per order, taken again at every change. A job is LEASED, not claimed:
// a run that dies leaves it to the next one, and an order that changes while its row is being written is written again.
import { and, eq, gt, gte, inArray, sql, type SQL } from "drizzle-orm";
import { MINUTE_MS } from "../../core/time";
import type { SheetOrder } from "../../shop/sheetRow";
import { inIds, rawBatch } from "../batch";
import type { Db } from "../client";
import { orderItems, orders, payments, scheduledJobs, tenants, type ScheduledJob, type Tenant } from "../schema";

const KIND = "sheets_sync";
export const LEASE_MS = 5 * MINUTE_MS;
/** From this failure in a row the owner sees the warning; later tries go once an hour, for a day. */
export const WARN_AFTER = 5;
const GIVE_UP_AFTER = WARN_AFTER + 24;
/** Orders written when a spreadsheet is connected. */
const FIRST_FILL = 200;

/** Part of the batch that changes the order. Nothing is written for a shop without a spreadsheet. */
export const syncOrderSql = (tenantId: string, orderId: string, now: number): SQL =>
  sql`insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at)
    select lower(hex(randomblob(16))), id, ${KIND}, ${orderId}, ${now}, 'pending', 0, ${now} from tenants where id = ${tenantId} and sheets_id is not null
    on conflict (kind, ref_id) do update set status = 'pending', run_at = excluded.run_at, attempts = case scheduled_jobs.status when 'pending' then scheduled_jobs.attempts else 0 end`;

/** `sheetsId` null = switched off. A new one gets the shop's latest orders. */
export async function connectSheet(db: Db, tenantId: string, sheetsId: string | null, now: number): Promise<void> {
  await rawBatch(db, [
    sql`update tenants set sheets_id = ${sheetsId} where id = ${tenantId}`,
    sheetsId === null
      ? sql`update scheduled_jobs set status = 'done' where tenant_id = ${tenantId} and kind = ${KIND} and status <> 'done'`
      : sql`insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at)
          select lower(hex(randomblob(16))), tenant_id, ${KIND}, id, ${now}, 'pending', 0, ${now} from (select id, tenant_id from orders where tenant_id = ${tenantId} order by created_at desc limit ${FIRST_FILL}) where true
          on conflict (kind, ref_id) do update set status = 'pending', run_at = excluded.run_at, attempts = 0`,
  ]);
}

/** Cron: takes the due jobs of all shops for five minutes. */
export async function leaseSync(db: Db, now: number, limit: number): Promise<ScheduledJob[]> {
  const due = sql`select id from scheduled_jobs where status = 'pending' and run_at <= ${now} and kind = ${KIND} order by run_at limit ${limit}`;
  return db.update(scheduledJobs).set({ runAt: now + LEASE_MS }).where(sql`${scheduledJobs.id} in (${due})`).returning();
}

/** Only jobs this run still holds: an order changed meanwhile has moved its job back to «now». */
const held = (jobs: readonly ScheduledJob[]) => and(inIds(scheduledJobs.id, jobs.map((j) => j.id)), eq(scheduledJobs.status, "pending"), eq(scheduledJobs.runAt, jobs[0]!.runAt));

export async function finishSync(db: Db, jobs: readonly ScheduledJob[]): Promise<void> {
  if (jobs.length > 0) await db.update(scheduledJobs).set({ status: "done", attempts: 0 }).where(held(jobs));
}

/** Again after 1, 5, 30, 30 minutes, then hourly for a day. */
export async function retrySync(db: Db, jobs: readonly ScheduledJob[], now: number): Promise<void> {
  if (jobs.length === 0) return;
  await db
    .update(scheduledJobs)
    .set({
      attempts: sql`${scheduledJobs.attempts} + 1`,
      runAt: sql`${now} + ${MINUTE_MS} * case ${scheduledJobs.attempts} when 0 then 1 when 1 then 5 when 2 then 30 when 3 then 30 else 60 end`,
      status: sql`case when ${scheduledJobs.attempts} + 1 >= ${GIVE_UP_AFTER} then 'failed' else 'pending' end`,
    })
    .where(held(jobs));
}

/** Google answers again: what waited for it goes now. */
export async function reviveSync(db: Db, tenantIds: readonly string[], now: number): Promise<void> {
  await db
    .update(scheduledJobs)
    .set({ status: "pending", runAt: now, attempts: 0 })
    .where(and(inArray(scheduledJobs.status, ["pending", "failed"]), eq(scheduledJobs.kind, KIND), gt(scheduledJobs.attempts, 0), inIds(scheduledJobs.tenantId, [...tenantIds])));
}

/** For the owner: is Google late, and when was the last row written. */
export async function syncState(db: Db, tenantId: string): Promise<{ late: boolean; writtenAt: number | null }> {
  const mine = and(eq(scheduledJobs.tenantId, tenantId), eq(scheduledJobs.kind, KIND));
  const [late, last] = await db.batch([
    db.select({ id: scheduledJobs.id }).from(scheduledJobs).where(and(mine, inArray(scheduledJobs.status, ["pending", "failed"]), gte(scheduledJobs.attempts, WARN_AFTER))).limit(1),
    db.select({ at: sql<number | null>`max(${scheduledJobs.runAt})` }).from(scheduledJobs).where(and(mine, eq(scheduledJobs.status, "done"))),
  ]);
  const at = last[0]?.at ?? null;
  return { late: late.length > 0, writtenAt: at === null ? null : at - LEASE_MS };
}

export interface SyncOrder extends SheetOrder {
  tenant: Tenant;
}

/** Orders of these jobs with everything a row needs, across shops. */
export async function syncOrders(db: Db, orderIds: readonly string[]): Promise<SyncOrder[]> {
  const [rows, shops, items, paid] = await db.batch([
    db.select().from(orders).where(inIds(orders.id, [...orderIds])),
    db.select().from(tenants).where(inArray(tenants.id, db.select({ id: orders.tenantId }).from(orders).where(inIds(orders.id, [...orderIds])))),
    db.select().from(orderItems).where(inIds(orderItems.orderId, [...orderIds])),
    db.select({ orderId: payments.orderId, status: payments.status, refundStatus: payments.refundStatus }).from(payments).where(inIds(payments.orderId, [...orderIds])),
  ]);
  return rows.flatMap((o) => {
    const tenant = shops.find((s) => s.id === o.tenantId);
    const mine = paid.filter((p) => p.orderId === o.id);
    const state = mine.some((p) => p.status === "success" && p.refundStatus !== "done") ? "paid" : mine.some((p) => p.status === "reversed" || p.refundStatus === "done") ? "refunded" : "none";
    return tenant ? [{ ...o, tenant, items: items.filter((i) => i.orderId === o.id), paid: state }] : [];
  });
}
