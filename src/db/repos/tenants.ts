// Shops and their teams. Every repository function takes tenantId right after db, except the ones that FIND the
// shop of a request (listed in tests/access.test.ts).
import { and, eq, lt, sql, type SQL } from "drizzle-orm";
import type { DemoView, Lang, Role, ShopSettings } from "../../../shared/types";
import type { Db } from "../client";
import { memberships, tenants, users, type Tenant } from "../schema";

/** last_active_at and last_seen_at are refreshed at most this often: every write costs D1 rows (§5). */
export const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export async function getTenant(db: Db, tenantId: string): Promise<Tenant | null> {
  return (await db.select().from(tenants).where(eq(tenants.id, tenantId)).get()) ?? null;
}

/** Demo: the visitor's own sandbox. */
export async function findDemoTenant(db: Db, ownerTgId: number): Promise<Tenant | null> {
  return (await db.select().from(tenants).where(and(eq(tenants.ownerTgId, ownerTgId), eq(tenants.mode, "demo"))).get()) ?? null;
}

/** Production: the one shop of this deployment. */
export async function findProductionTenant(db: Db): Promise<Tenant | null> {
  return (await db.select().from(tenants).where(eq(tenants.mode, "production")).limit(1).get()) ?? null;
}

export async function touchTenant(db: Db, tenantId: string, now: number): Promise<void> {
  await db
    .update(tenants)
    .set({ lastActiveAt: now })
    .where(and(eq(tenants.id, tenantId), lt(tenants.lastActiveAt, now - TOUCH_INTERVAL_MS)));
}

/** The demo's role switch (F-A1). */
export async function setDemoView(db: Db, tenantId: string, view: DemoView): Promise<void> {
  await db.update(tenants).set({ demoView: view }).where(and(eq(tenants.id, tenantId), eq(tenants.mode, "demo")));
}

/** Field by field inside the stored JSON: two settings changed at once don't undo each other. */
export function patchSettingsSql(tenantId: string, name: string | undefined, settings: Partial<ShopSettings>): SQL[] {
  const fields = Object.entries(settings).filter(([, v]) => v !== undefined);
  const pairs = fields.map(([key, value]) => sql`${`$.${key}`}, json(${JSON.stringify(value)})`);
  return [
    ...(name === undefined ? [] : [sql`update tenants set name = ${name} where id = ${tenantId}`]),
    ...(pairs.length === 0 ? [] : [sql`update tenants set settings = json_set(settings, ${sql.join(pairs, sql`, `)}) where id = ${tenantId}`]),
  ];
}

/** Telegram ids of the shop's team that can be written to. */
export async function teamToNotify(db: Db, tenantId: string): Promise<{ tgId: number; lang: Lang }[]> {
  return db
    .select({ tgId: users.tgId, lang: users.lang })
    .from(memberships)
    .innerJoin(users, eq(users.tgId, memberships.tgId))
    .where(and(eq(memberships.tenantId, tenantId), eq(users.botBlocked, false)));
}

/** null = a buyer. */
export async function memberRole(db: Db, tenantId: string, tgId: number): Promise<Role | null> {
  const row = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.tenantId, tenantId), eq(memberships.tgId, tgId)))
    .get();
  return row?.role ?? null;
}
