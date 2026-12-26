// The team of a shop and its invitations (A-10).
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { Role } from "../../../shared/types";
import type { Db } from "../client";
import { invites, memberships, users } from "../schema";

export async function team(db: Db, tenantId: string): Promise<{ tgId: number; name: string; username: string | null; role: Role }[]> {
  return db
    .select({ tgId: memberships.tgId, name: users.firstName, username: users.username, role: memberships.role })
    .from(memberships)
    .innerJoin(users, eq(users.tgId, memberships.tgId))
    .where(eq(memberships.tenantId, tenantId))
    .orderBy(desc(memberships.role), asc(memberships.createdAt));
}

export async function removeManager(db: Db, tenantId: string, tgId: number): Promise<boolean> {
  const r = await db.delete(memberships).where(and(eq(memberships.tenantId, tenantId), eq(memberships.tgId, tgId), eq(memberships.role, "manager")));
  return r.meta.changes > 0;
}

export async function addInvite(db: Db, tenantId: string, row: { token: string; createdBy: number; expiresAt: number }): Promise<void> {
  await db.insert(invites).values({ ...row, tenantId, role: "manager" });
}

/** One batch: the first statement takes the invitation (one person, before it runs out), the second lets them in. */
export function takeInviteSql(tenantId: string, token: string, tgId: number, now: number): SQL[] {
  return [
    sql`update invites set used_by = ${tgId}, used_at = ${now} where token = ${token} and tenant_id = ${tenantId} and used_by is null and expires_at > ${now}`,
    sql`insert into memberships (tenant_id, tg_id, role, created_at) select tenant_id, ${tgId}, role, ${now} from invites
      where token = ${token} and tenant_id = ${tenantId} and used_by = ${tgId} and used_at = ${now} on conflict do nothing`,
  ];
}
