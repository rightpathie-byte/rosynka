// Chats with Mia, for the admin's list (A-06). Writing them: repos/mia.ts.
import { and, desc, eq, getTableColumns, gt, gte, inArray, sql } from "drizzle-orm";
import type { AdminDialog, DialogFilter } from "../../data/types";
import type { Db } from "../client";
import { aiDialogs, customers } from "../schema";

/** Buyers waiting for a person of the team. */
export async function countWaiting(db: Db, tenantId: string): Promise<number> {
  const r = await db.select({ n: sql<number>`count(*)` }).from(aiDialogs).where(and(eq(aiDialogs.tenantId, tenantId), eq(aiDialogs.status, "waiting_human"))).get();
  return r?.n ?? 0;
}

export async function listDialogs(db: Db, tenantId: string, { tab = "all", since, limit = 50 }: DialogFilter): Promise<AdminDialog[]> {
  return db
    .select({
      ...getTableColumns(aiDialogs),
      customerName: customers.name,
      lastText: sql<string | null>`(select m.text from ai_messages m where m.dialog_id = ${aiDialogs.id} and m.tenant_id = ${tenantId} order by m.created_at desc, m.rowid desc limit 1)`,
    })
    .from(aiDialogs)
    .innerJoin(customers, eq(customers.id, aiDialogs.customerId))
    .where(
      and(
        eq(aiDialogs.tenantId, tenantId),
        tab === "handover" ? inArray(aiDialogs.status, ["waiting_human", "human"]) : undefined,
        tab === "unknown" ? gt(aiDialogs.unknownCount, 0) : undefined,
        since === undefined ? undefined : gte(aiDialogs.lastAt, since),
      ),
    )
    .orderBy(desc(aiDialogs.lastAt))
    .limit(limit);
}
