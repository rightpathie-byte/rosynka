// The queue of messages about orders (06-architecture §8.3). A message is written in the SAME batch as the change it
// tells about: none is lost, and one (kind, ref) is told once (JB-01).
// Before sending a job is CLAIMED (pending → done), so two runs never send one message twice.
import { and, eq, gte, inArray, lt, lte, sql, type SQL } from "drizzle-orm";
import { newId } from "../../core/ids";
import { inIds } from "../batch";
import type { Db } from "../client";
import { customers, orderItems, orders, payments, scheduledJobs, tenants, users, type Order, type OrderItem, type Payment, type ScheduledJob, type Tenant, type User } from "../schema";
import { syncOrderSql } from "./sheets";

export type BuyerNews = "new_cod" | "paid" | "confirmed" | "shipped" | "pickup_ready" | "completed" | "cancelled" | "expired" | "refunded" | "too_late";
export type TeamNews = "new" | "refund_failed" | "mismatch";

/** To the buyer, ref «order:news»; to one person of the team, ref «order:news:tgId». */
export const MESSAGE_KINDS = ["order_msg", "adm_msg"] as const;

export function newsSql(tenantId: string, orderId: string, news: { buyer?: BuyerNews | null; team?: TeamNews | null }, now: number): SQL[] {
  const into = sql`insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at)`;
  return [
    syncOrderSql(tenantId, orderId, now),
    ...(news.buyer ? [sql`${into} values (${newId()}, ${tenantId}, 'order_msg', ${`${orderId}:${news.buyer}`}, ${now}, 'pending', 0, ${now}) on conflict do nothing`] : []),
    ...(news.team
      ? [
          sql`${into} select lower(hex(randomblob(16))), ${tenantId}, 'adm_msg', ${`${orderId}:${news.team}:`} || tg_id, ${now}, 'pending', 0, ${now}
            from memberships where tenant_id = ${tenantId} on conflict do nothing`,
        ]
      : []),
  ];
}

const due = (now: number) => and(eq(scheduledJobs.status, "pending"), lte(scheduledJobs.runAt, now));

/** Messages of one order, to be sent right after the request that made them. */
export async function orderMessages(db: Db, tenantId: string, orderId: string, now: number): Promise<ScheduledJob[]> {
  return db
    .select()
    .from(scheduledJobs)
    .where(and(inArray(scheduledJobs.kind, [...MESSAGE_KINDS]), gte(scheduledJobs.refId, `${orderId}:`), lt(scheduledJobs.refId, `${orderId};`), eq(scheduledJobs.tenantId, tenantId), due(now)));
}

/** Cron: messages of all shops. */
export async function dueMessages(db: Db, now: number, limit: number): Promise<ScheduledJob[]> {
  return db
    .select()
    .from(scheduledJobs)
    .where(and(due(now), inArray(scheduledJobs.kind, [...MESSAGE_KINDS])))
    .orderBy(scheduledJobs.runAt)
    .limit(limit);
}

/** true = this run took the job and must do it; false = another one did. */
export async function claimJob(db: Db, job: ScheduledJob): Promise<boolean> {
  const r = await db
    .update(scheduledJobs)
    .set({ status: "done" })
    .where(and(eq(scheduledJobs.id, job.id), eq(scheduledJobs.status, "pending"), eq(scheduledJobs.runAt, job.runAt)))
    .run();
  return r.meta.changes === 1;
}

/** A claimed job whose message was surely NOT delivered: again at `runAt`, or given up. */
export async function putBack(db: Db, job: ScheduledJob, runAt: number | null): Promise<void> {
  await db
    .update(scheduledJobs)
    .set({ attempts: job.attempts + 1, ...(runAt === null ? { status: "failed" as const } : { status: "pending" as const, runAt }) })
    .where(and(eq(scheduledJobs.id, job.id), eq(scheduledJobs.status, "done")));
}

export interface MessageData {
  orders: (Order & { items: OrderItem[]; buyerTgId: number })[];
  tenants: Tenant[];
  users: User[];
  payments: Payment[];
}

/** Everything the messages about these orders need, in one round trip. */
export async function messageData(db: Db, orderIds: readonly string[], teamIds: readonly number[]): Promise<MessageData> {
  const ids = (column: Parameters<typeof inIds>[0]) => inIds(column, orderIds);
  const [found, items, shops, people, paid] = await db.batch([
    db.select({ order: orders, buyerTgId: customers.tgId }).from(orders).innerJoin(customers, eq(customers.id, orders.customerId)).where(ids(orders.id)),
    db.select().from(orderItems).where(ids(orderItems.orderId)),
    db.select().from(tenants).where(inArray(tenants.id, db.select({ id: orders.tenantId }).from(orders).where(ids(orders.id)))),
    db
      .select()
      .from(users)
      .where(
        sql`${users.tgId} in (select value from json_each(${JSON.stringify(teamIds)})) or ${users.tgId} in (select c.tg_id from customers c join orders o on o.customer_id = c.id where o.id in (select value from json_each(${JSON.stringify(orderIds)})))`,
      ),
    db.select().from(payments).where(ids(payments.orderId)),
  ]);
  return { orders: found.map(({ order, buyerTgId }) => ({ ...order, buyerTgId, items: items.filter((i) => i.orderId === order.id) })), tenants: shops, users: people, payments: paid };
}
