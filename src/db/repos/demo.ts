// Demo sandboxes (06-architecture §5). The daily reset and the removal of idle ones join in stage 11.
import { sql, type SQL } from "drizzle-orm";
import { insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { tenants, type Tenant } from "../schema";

/**
 * A new sandbox and its owner's role, one atomic batch: 4 + 2 written rows, and `userSql` adds the person (1).
 * Writes nothing over the day's limit, or when a parallel first request of the same visitor was faster (the app opens
 * with several at once). The caller reads the sandbox again to learn the outcome.
 * There is no counter to write: today's sandboxes are counted, through the index on last_active_at.
 */
export async function insertSandbox(db: Db, tenantId: string, row: Omit<Tenant, "id" | "ownerTgId"> & { ownerTgId: number }, o: { dayStart: number; limit: number; userSql: SQL[] }): Promise<void> {
  const underLimit = sql`(select count(*) from tenants where last_active_at >= ${o.dayStart} and created_at >= ${o.dayStart} and mode = 'demo') < ${o.limit}`;
  await rawBatch(db, [
    ...insertRows(tenants, [{ ...row, id: tenantId }], { where: underLimit, onConflict: sql`on conflict do nothing` }),
    ...o.userSql,
    sql`insert into memberships (tenant_id, tg_id, role, created_at) select ${tenantId}, ${row.ownerTgId}, 'owner', ${row.createdAt}
      where exists (select 1 from tenants where id = ${tenantId})`,
  ]);
}

/** Adds the visitor's changes of this demo day (DM-08). false = over the limit, nothing is written. */
export async function countDemoChanges(db: Db, tenantId: string, cost: number, max: number): Promise<boolean> {
  const [r] = await rawBatch(db, [sql`update tenants set demo_changes = demo_changes + ${cost} where id = ${tenantId} and demo_changes + ${cost} <= ${max}`]);
  return (r?.meta.changes ?? 0) > 0;
}
