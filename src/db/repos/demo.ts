// Demo sandboxes (06-architecture §5): made under a daily limit, reset at the first visit of a demo day, removed when
// nobody comes. And the visitor's changes to synthetic data.
import { and, eq, sql, type SQL } from "drizzle-orm";
import { inIds, insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { demoOverrides, tenants, type Tenant } from "../schema";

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

// ── Changes to synthetic data ──

export async function readDemoOverrides<T>(db: Db, tenantId: string, refIds?: readonly string[]): Promise<Map<string, T>> {
  const rows = await db
    .select()
    .from(demoOverrides)
    .where(and(eq(demoOverrides.tenantId, tenantId), refIds && inIds(demoOverrides.refId, refIds)));
  return new Map(rows.map((r) => [r.refId, JSON.parse(r.data) as T]));
}

/** `was` — the version this change follows; 1 = as it was born. false = another change was faster. */
export async function putOverride(db: Db, tenantId: string, refId: string, data: { version: number }, was: number, now: number): Promise<boolean> {
  const [r] = await rawBatch(db, [
    sql`insert into demo_overrides (tenant_id, ref_id, data, updated_at) select ${tenantId}, ${refId}, ${JSON.stringify(data)}, ${now}
      where ${was} = 1 or exists (select 1 from demo_overrides where tenant_id = ${tenantId} and ref_id = ${refId})
      on conflict (tenant_id, ref_id) do update set data = excluded.data, updated_at = excluded.updated_at where json_extract(demo_overrides.data, '$.version') = ${was}`,
  ]);
  return (r?.meta.changes ?? 0) > 0;
}

// ── The reset and the removal ──

/**
 * Everything the visitor has made, children first. `when` stands in every statement. What stays: the person, their
 * role, name, phone and language; and the count of Mia's answers, or a reset would give new ones.
 * Rows are found through indexes only: a full scan here would eat D1's daily allowance of READ rows.
 */
export function wipeSql(tenantId: string, promoIds: readonly string[], when: SQL): SQL[] {
  const shopOrders = sql`(select id from orders where tenant_id = ${tenantId})`;
  const dialogs = sql`(select id from ai_dialogs where tenant_id = ${tenantId})`;
  const buyers = sql`(select id from customers where tenant_id = ${tenantId})`;
  const buyerCarts = sql`(select id from carts where customer_id in ${buyers})`;
  const jobs = (kinds: SQL, refs: SQL) => sql`delete from scheduled_jobs where kind in (${kinds}) and ref_id in ${refs} and ${when}`;
  const own = (table: string) => sql`delete from ${sql.identifier(table)} where tenant_id = ${tenantId} and ${when}`;
  return [
    jobs(sql`'sheets_sync'`, shopOrders),
    // «order:news» and «order:news:member».
    sql`delete from scheduled_jobs where id in (select j.id from orders o cross join scheduled_jobs j where o.tenant_id = ${tenantId} and j.kind in ('order_msg', 'adm_msg') and j.ref_id >= o.id || ':' and j.ref_id < o.id || ';') and ${when}`,
    jobs(sql`'handover_timeout'`, dialogs),
    jobs(sql`'broadcast'`, sql`(select id from broadcasts where tenant_id = ${tenantId})`),
    own("broadcasts"),
    sql`delete from ai_handover_msgs where manager_tg_id in (select tg_id from memberships where tenant_id = ${tenantId}) and tenant_id = ${tenantId} and ${when}`,
    sql`delete from ai_messages where dialog_id in ${dialogs} and ${when}`,
    own("ai_dialogs"),
    own("ai_unknown"),
    sql`delete from promo_uses where promo_id in (select value from json_each(${JSON.stringify(promoIds)}) union select id from promo_codes where tenant_id = ${tenantId}) and order_id in ${shopOrders} and ${when}`,
    sql`delete from payment_events where rowid in (select e.rowid from orders o cross join payments p cross join payment_events e where o.tenant_id = ${tenantId} and p.order_id = o.id and e.provider = p.provider and e.invoice_id = p.invoice_id) and ${when}`,
    sql`delete from payments where order_id in ${shopOrders} and ${when}`,
    sql`delete from order_events where order_id in ${shopOrders} and ${when}`,
    sql`delete from order_items where order_id in ${shopOrders} and ${when}`,
    own("orders"),
    sql`delete from cart_items where cart_id in ${buyerCarts} and ${when}`,
    sql`delete from carts where customer_id in ${buyers} and ${when}`,
    sql`delete from favorites where customer_id in ${buyers} and ${when}`,
    ...["demo_overrides", "stock_overrides", "media", "kb_articles", "banners", "promo_codes", "product_images", "variants", "products", "categories"].map(own),
  ];
}

export interface ResetTo {
  day: string;
  name: string;
  settings: string;
  sheetsId: string | null;
  promoIds: readonly string[];
}

/** `daily`: only once per demo day, however many first requests come at once (DM-03). Without it: the button. */
export async function resetSandbox(db: Db, tenantId: string, to: ResetTo, daily: boolean): Promise<void> {
  const when = daily ? sql`exists (select 1 from tenants where id = ${tenantId} and mode = 'demo' and coalesce(demo_day, '') < ${to.day})` : sql`exists (select 1 from tenants where id = ${tenantId} and mode = 'demo')`;
  await rawBatch(db, [
    ...wipeSql(tenantId, to.promoIds, when),
    sql`update customers set last_delivery = null where tenant_id = ${tenantId} and last_delivery is not null and ${when}`,
    daily
      ? sql`update tenants set demo_day = ${to.day}, materialized = 0, name = ${to.name}, settings = ${to.settings}, sheets_id = ${to.sheetsId}, demo_changes = 0, demo_view = 'buyer' where id = ${tenantId} and ${when}`
      : sql`update tenants set materialized = 0, name = ${to.name}, settings = ${to.settings}, sheets_id = ${to.sheetsId} where id = ${tenantId} and ${when}`,
  ]);
}

/** Cron: sandboxes nobody has opened since `before`. */
export async function idleSandboxes(db: Db, before: number, limit: number): Promise<{ id: string; ownerTgId: number | null }[]> {
  return db
    .select({ id: tenants.id, ownerTgId: tenants.ownerTgId })
    .from(tenants)
    .where(sql`${tenants.lastActiveAt} < ${before} and ${tenants.mode} = 'demo'`)
    .orderBy(tenants.lastActiveAt)
    .limit(limit);
}

/** With the visitor's name and phone (DM-09). Nothing happens if they have come back meanwhile. */
export async function deleteSandbox(db: Db, tenantId: string, ownerTgId: number | null, promoIds: readonly string[], before: number): Promise<void> {
  const when = sql`exists (select 1 from tenants where id = ${tenantId} and mode = 'demo' and last_active_at < ${before})`;
  await rawBatch(db, [
    ...wipeSql(tenantId, promoIds, when),
    sql`delete from ai_usage where tenant_id = ${tenantId} and ${when}`,
    sql`delete from customers where tenant_id = ${tenantId} and ${when}`,
    sql`delete from memberships where tenant_id = ${tenantId} and ${when}`,
    sql`delete from tenants where id = ${tenantId} and mode = 'demo' and last_active_at < ${before}`,
    sql`delete from users where tg_id = ${ownerTgId} and not exists (select 1 from tenants where owner_tg_id = ${ownerTgId})`,
  ]);
}
