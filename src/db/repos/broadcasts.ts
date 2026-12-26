// Broadcasts and the people they go to (A-07). Only those who agreed to the news and have not blocked the bot.
import { and, asc, desc, eq, gt, sql, type SQL } from "drizzle-orm";
import { AUDIENCES, type Audience } from "../../../shared/constants";
import type { Lang } from "../../../shared/types";
import { newId } from "../../core/ids";
import { insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { broadcasts, customers, scheduledJobs, users, type ScheduledJob } from "../schema";

export type Broadcast = typeof broadcasts.$inferSelect;

/** Correlated with the row of `customers`. */
const BOUGHT = sql`exists (select 1 from orders o where o.customer_id = ${customers.id} and o.status in ('new', 'confirmed', 'shipped', 'completed'))`;
const CONDITION: Record<Audience, SQL> = {
  all: sql`1`,
  bought: BOUGHT,
  not_bought: sql`not ${BOUGHT}`,
  has_cart: sql`exists (select 1 from carts k join cart_items i on i.cart_id = k.id where k.customer_id = ${customers.id})`,
};

const reachable = (tenantId: string) => and(eq(customers.tenantId, tenantId), eq(customers.newsOptIn, true), eq(users.botBlocked, false));

export async function countAudiences(db: Db, tenantId: string): Promise<Record<Audience, number>> {
  const n = (a: Audience) => sql<number>`coalesce(sum(${CONDITION[a]}), 0)`;
  const row = await db
    .select({ all: n("all"), bought: n("bought"), not_bought: n("not_bought"), has_cart: n("has_cart") })
    .from(customers)
    .innerJoin(users, eq(users.tgId, customers.tgId))
    .where(reachable(tenantId))
    .get();
  return Object.fromEntries(AUDIENCES.map((a) => [a, row?.[a] ?? 0])) as Record<Audience, number>;
}

export interface Recipient {
  id: string;
  tgId: number;
  lang: Lang;
}

/** The next people in the order of their ids: a broadcast goes on from its cursor. */
export async function nextRecipients(db: Db, tenantId: string, audience: Audience, cursor: string | null, limit: number): Promise<Recipient[]> {
  return db
    .select({ id: customers.id, tgId: customers.tgId, lang: users.lang })
    .from(customers)
    .innerJoin(users, eq(users.tgId, customers.tgId))
    .where(and(reachable(tenantId), CONDITION[audience], cursor === null ? undefined : gt(customers.id, cursor)))
    .orderBy(asc(customers.id))
    .limit(limit);
}

/** With its job, unless there has already been one since `after`. false = there has. */
export async function addBroadcast(db: Db, tenantId: string, b: Pick<Broadcast, "id" | "audience" | "textUk" | "textEn" | "image" | "button" | "total" | "createdBy">, o: { now: number; after: number }): Promise<boolean> {
  const row: Broadcast = { ...b, tenantId, status: "sending", sent: 0, failed: 0, clicks: 0, cursor: null, createdAt: o.now, finishedAt: null };
  const job: ScheduledJob = { id: newId(), tenantId, kind: "broadcast", refId: b.id, payload: null, runAt: o.now, status: "pending", attempts: 0, createdAt: o.now };
  const results = await rawBatch(db, [
    ...insertRows(broadcasts, [row], { where: sql`not exists (select 1 from broadcasts where tenant_id = ${tenantId} and created_at > ${o.after})` }),
    ...insertRows(scheduledJobs, [job], { where: sql`exists (select 1 from broadcasts where id = ${b.id})` }),
  ]);
  return (results[0]?.meta.changes ?? 0) > 0;
}

export async function listBroadcasts(db: Db, tenantId: string, limit = 20): Promise<Broadcast[]> {
  return db.select().from(broadcasts).where(eq(broadcasts.tenantId, tenantId)).orderBy(desc(broadcasts.createdAt)).limit(limit);
}

export async function getBroadcast(db: Db, tenantId: string, id: string): Promise<Broadcast | null> {
  return (await db.select().from(broadcasts).where(and(eq(broadcasts.tenantId, tenantId), eq(broadcasts.id, id))).get()) ?? null;
}

/**
 * Takes the people up to `next` BEFORE writing to them: a run that dies half-way skips the rest of its people, and nobody
 * gets the same news twice. false = another run was faster.
 */
export async function claimRecipients(db: Db, tenantId: string, b: Pick<Broadcast, "id" | "cursor">, next: string): Promise<boolean> {
  const [r] = await rawBatch(db, [sql`update broadcasts set cursor = ${next} where id = ${b.id} and tenant_id = ${tenantId} and status = 'sending' and cursor is ${b.cursor}`]);
  return r?.meta.changes === 1;
}

/** What a run has done. `cursor` — the last person who was written to; `runAt` null = everybody was. */
export async function broadcastStep(db: Db, tenantId: string, id: string, step: { sent: number; failed: number; cursor: string | null; runAt: number | null; now: number }): Promise<void> {
  const done = step.runAt === null;
  await rawBatch(db, [
    sql`update broadcasts set sent = sent + ${step.sent}, failed = failed + ${step.failed}, cursor = ${step.cursor}, status = ${done ? "done" : "sending"}, finished_at = ${done ? step.now : null}
      where id = ${id} and tenant_id = ${tenantId}`,
    done
      ? sql`update scheduled_jobs set status = 'done' where kind = 'broadcast' and ref_id = ${id} and tenant_id = ${tenantId}`
      : sql`update scheduled_jobs set run_at = ${step.runAt} where kind = 'broadcast' and ref_id = ${id} and tenant_id = ${tenantId}`,
  ]);
}

/** Somebody opened the shop from the button. */
export async function countClick(db: Db, tenantId: string, id: string): Promise<void> {
  await rawBatch(db, [sql`update broadcasts set clicks = clicks + 1 where id = ${id} and tenant_id = ${tenantId}`]);
}

/** Cron: a broadcast that has people left. */
export async function dueBroadcast(db: Db, now: number): Promise<{ tenantId: string; id: string } | null> {
  const row = await db
    .select({ tenantId: scheduledJobs.tenantId, id: scheduledJobs.refId })
    .from(scheduledJobs)
    .where(and(eq(scheduledJobs.kind, "broadcast"), eq(scheduledJobs.status, "pending"), sql`${scheduledJobs.runAt} <= ${now}`))
    .orderBy(asc(scheduledJobs.runAt))
    .limit(1)
    .get();
  return row ?? null;
}
