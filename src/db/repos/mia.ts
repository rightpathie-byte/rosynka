// Chats with Mia: the dialog, its messages, the day's limits, ready answers and «Мія не знала» (07-ai §3–§6).
import { and, desc, eq, inArray, lte, sql, type SQL } from "drizzle-orm";
import type { Lang, MiaPick } from "../../../shared/types";
import { newId } from "../../core/ids";
import { insertRows, rawBatch } from "../batch";
import type { Db } from "../client";
import { aiCache, aiDialogs, aiHandoverMsgs, aiMessages, aiUnknown, aiUsage, customers, scheduledJobs, users, type AiDialog } from "../schema";

export type AiMessageRow = typeof aiMessages.$inferSelect;
export type NewMessage = Pick<AiMessageRow, "role" | "text" | "channel"> & { picks?: readonly MiaPick[]; tgMessageId?: number };

// ── Dialog ──

export async function findDialog(db: Db, tenantId: string, customerId: string): Promise<AiDialog | null> {
  return (await db.select().from(aiDialogs).where(and(eq(aiDialogs.customerId, customerId), eq(aiDialogs.tenantId, tenantId))).get()) ?? null;
}

/** The dialog with the buyer's Telegram account and language. */
export async function getDialog(db: Db, tenantId: string, dialogId: string): Promise<(AiDialog & { tgId: number; name: string; lang: Lang; username: string | null }) | null> {
  const row = await db
    .select({ dialog: aiDialogs, tgId: customers.tgId, name: customers.name, lang: users.lang, username: users.username })
    .from(aiDialogs)
    .innerJoin(customers, eq(customers.id, aiDialogs.customerId))
    .innerJoin(users, eq(users.tgId, customers.tgId))
    .where(and(eq(aiDialogs.id, dialogId), eq(aiDialogs.tenantId, tenantId)))
    .get();
  return row ? { ...row.dialog, tgId: row.tgId, name: row.name, lang: row.lang, username: row.username } : null;
}

export async function openDialog(db: Db, tenantId: string, customerId: string, now: number): Promise<AiDialog> {
  const found = await findDialog(db, tenantId, customerId);
  if (found) return found;
  await db
    .insert(aiDialogs)
    .values({ id: newId(), tenantId, customerId, status: "ai", lastAt: now, createdAt: now })
    .onConflictDoNothing()
    .run();
  return (await findDialog(db, tenantId, customerId))!;
}

/** The last messages, the oldest first. */
export async function readMessages(db: Db, tenantId: string, dialogId: string, limit: number): Promise<AiMessageRow[]> {
  const rows = await db
    .select()
    .from(aiMessages)
    .where(and(eq(aiMessages.dialogId, dialogId), eq(aiMessages.tenantId, tenantId)))
    // The question and its answer may have the same moment: then the one written later.
    .orderBy(desc(aiMessages.createdAt), desc(sql`${aiMessages}.rowid`))
    .limit(limit);
  return rows.reverse();
}

/** `set` — what changes in the dialog together with the new messages. */
export function addMessagesSql(tenantId: string, dialogId: string, list: readonly NewMessage[], now: number, set: { status?: AiDialog["status"]; context?: string | null; unknown?: number; handoverAt?: number | null; managerTgId?: number | null } = {}): { ids: string[]; sql: SQL[] } {
  const rows = list.map((m) => ({ id: newId(), tenantId, dialogId, role: m.role, text: m.text, productIds: m.picks?.length ? JSON.stringify(m.picks) : null, channel: m.channel, tgMessageId: m.tgMessageId ?? null, createdAt: now }));
  const more = [
    ...(set.status === undefined ? [] : [sql`, status = ${set.status}`]),
    ...(set.context === undefined ? [] : [sql`, context = ${set.context}`]),
    ...(set.unknown ? [sql`, unknown_count = unknown_count + ${set.unknown}`] : []),
    ...(set.handoverAt === undefined ? [] : [sql`, handover_at = ${set.handoverAt}`]),
    ...(set.managerTgId === undefined ? [] : [sql`, manager_tg_id = ${set.managerTgId}`]),
  ];
  return {
    ids: rows.map((r) => r.id),
    sql: [...(rows.length > 0 ? insertRows(aiMessages, rows) : []), sql`update ai_dialogs set last_at = ${now}${sql.join(more)} where id = ${dialogId} and tenant_id = ${tenantId}`],
  };
}

export async function addMessages(db: Db, tenantId: string, dialogId: string, list: readonly NewMessage[], now: number, set?: Parameters<typeof addMessagesSql>[4]): Promise<string[]> {
  const { ids, sql: statements } = addMessagesSql(tenantId, dialogId, list, now, set);
  await rawBatch(db, statements);
  return ids;
}

/** true = the dialog was in one of `from` and has moved: of two at once only one does. */
export async function moveDialog(db: Db, tenantId: string, dialogId: string, from: readonly AiDialog["status"][], to: AiDialog["status"], o: { handoverAt: number | null; managerTgId?: number | null }): Promise<boolean> {
  const r = await db
    .update(aiDialogs)
    .set({ status: to, handoverAt: o.handoverAt, ...(o.managerTgId === undefined ? {} : { managerTgId: o.managerTgId }) })
    .where(and(eq(aiDialogs.id, dialogId), eq(aiDialogs.tenantId, tenantId), inArray(aiDialogs.status, [...from])))
    .run();
  return r.meta.changes === 1;
}

// ── Limits (§4) ──

/** The shop's own row of a day. */
const SHOP = "*";
const addUsage = (tenantId: string, day: string, customerId: string, count: number, cost: number, limit = Number.MAX_SAFE_INTEGER): SQL =>
  sql`insert into ai_usage (tenant_id, day, customer_id, count, tokens) values (${tenantId}, ${day}, ${customerId}, ${count}, ${cost})
    on conflict (tenant_id, day, customer_id) do update set count = max(0, count + ${count}), tokens = tokens + ${cost} where count < ${limit}`;

/** One more question of this buyer today. false = there are none left. */
export async function takeQuestion(db: Db, tenantId: string, customerId: string, day: string, limit: number): Promise<boolean> {
  const [r] = await rawBatch(db, [addUsage(tenantId, day, customerId, 1, 0, limit)]);
  return (r?.meta.changes ?? 0) > 0;
}
/** Mia did not answer: the question is not counted. */
export async function returnQuestion(db: Db, tenantId: string, customerId: string, day: string): Promise<void> {
  await rawBatch(db, [addUsage(tenantId, day, customerId, -1, 0)]);
}
export async function questionsToday(db: Db, tenantId: string, customerId: string, day: string): Promise<number> {
  const row = await db.select({ n: aiUsage.count }).from(aiUsage).where(and(eq(aiUsage.tenantId, tenantId), eq(aiUsage.day, day), eq(aiUsage.customerId, customerId))).get();
  return row?.n ?? 0;
}
/** `day` in UTC: Cloudflare starts a new day then. */
export const spendSql = (tenantId: string, day: string, cost: number): SQL => addUsage(tenantId, day, SHOP, 1, cost);

/** What `ai:eval` has cost. The table wants a shop: the one opened last. No answer is counted, it was not for a buyer. */
export const spendTestSql = (day: string, cost: number): SQL =>
  sql`insert into ai_usage (tenant_id, day, customer_id, count, tokens) select id, ${day}, ${SHOP}, 0, ${cost} from tenants where true order by last_active_at desc limit 1
    on conflict (tenant_id, day, customer_id) do update set tokens = tokens + excluded.tokens`;

/** Of ALL shops of this Worker: they share one allowance. `period` — "2026-12-19" or "2026-12". */
export async function spentIn(db: Db, period: string): Promise<number> {
  const row = await db.select({ n: sql<number>`coalesce(sum(${aiUsage.tokens}), 0)` }).from(aiUsage).where(and(eq(aiUsage.customerId, SHOP), sql`substr(${aiUsage.day}, 1, ${period.length}) = ${period}`)).get();
  return row?.n ?? 0;
}

// ── Ready answers to the hints (§4.4) ──

/** `scope`: the preset (one answer for all visitors of the demo) or the shop. */
export async function readAnswer(db: Db, scope: string, key: string, lang: Lang, version: string): Promise<string | null> {
  const row = await db.select({ answer: aiCache.answer }).from(aiCache).where(and(eq(aiCache.scope, scope), eq(aiCache.key, key), eq(aiCache.lang, lang), eq(aiCache.catalogVersion, version))).get();
  return row?.answer ?? null;
}
export async function keepAnswer(db: Db, scope: string, row: { key: string; lang: Lang; version: string; answer: string; now: number }): Promise<void> {
  await rawBatch(db, [
    sql`insert into ai_cache (scope, key, lang, catalog_version, answer, created_at) values (${scope}, ${row.key}, ${row.lang}, ${row.version}, ${row.answer}, ${row.now})
      on conflict (scope, key, lang) do update set catalog_version = excluded.catalog_version, answer = excluded.answer, created_at = excluded.created_at`,
  ]);
}

// ── «Мія не знала» (AI-12) ──

export const unknownSql = (tenantId: string, key: string, sample: string, now: number): SQL =>
  sql`insert into ai_unknown (tenant_id, question_key, sample, count, last_at) values (${tenantId}, ${key}, ${sample}, 1, ${now})
    on conflict (tenant_id, question_key) do update set count = count + 1, last_at = excluded.last_at`;

export async function topUnknown(db: Db, tenantId: string, limit = 50): Promise<{ key: string; sample: string; count: number; lastAt: number }[]> {
  return db
    .select({ key: aiUnknown.questionKey, sample: aiUnknown.sample, count: aiUnknown.count, lastAt: aiUnknown.lastAt })
    .from(aiUnknown)
    .where(eq(aiUnknown.tenantId, tenantId))
    .orderBy(desc(aiUnknown.count), desc(aiUnknown.lastAt))
    .limit(limit);
}
export async function forgetUnknown(db: Db, tenantId: string, key: string): Promise<void> {
  await db.delete(aiUnknown).where(and(eq(aiUnknown.tenantId, tenantId), eq(aiUnknown.questionKey, key))).run();
}

// ── A person of the team in the chat (F-AI3) ──

/** The message in a manager's Telegram that answers to this dialog when it is replied to. */
export async function linkMessages(db: Db, tenantId: string, dialogId: string, list: readonly { managerTgId: number; tgMessageId: number }[]): Promise<void> {
  if (list.length > 0) await rawBatch(db, insertRows(aiHandoverMsgs, list.map((m) => ({ ...m, tenantId, dialogId })), { onConflict: sql`on conflict do nothing` }));
}
export async function dialogOfMessage(db: Db, tenantId: string, managerTgId: number, tgMessageId: number): Promise<string | null> {
  const row = await db.select({ id: aiHandoverMsgs.dialogId }).from(aiHandoverMsgs).where(and(eq(aiHandoverMsgs.managerTgId, managerTgId), eq(aiHandoverMsgs.tgMessageId, tgMessageId), eq(aiHandoverMsgs.tenantId, tenantId))).get();
  return row?.id ?? null;
}

/** 24 h without a manager → back to Mia. Every answer of a manager starts the time again; `runAt` null = nobody is waited for. */
export const timeoutSql = (tenantId: string, dialogId: string, runAt: number | null, now: number): SQL =>
  runAt === null
    ? sql`update scheduled_jobs set status = 'done' where kind = 'handover_timeout' and ref_id = ${dialogId} and tenant_id = ${tenantId}`
    : sql`insert into scheduled_jobs (id, tenant_id, kind, ref_id, run_at, status, attempts, created_at) values (${newId()}, ${tenantId}, 'handover_timeout', ${dialogId}, ${runAt}, 'pending', 0, ${now})
        on conflict (kind, ref_id) do update set run_at = excluded.run_at, status = 'pending'`;

/** Cron: of all shops. */
export async function dueTimeouts(db: Db, now: number, limit: number): Promise<{ tenantId: string; refId: string }[]> {
  return db
    .select({ tenantId: scheduledJobs.tenantId, refId: scheduledJobs.refId })
    .from(scheduledJobs)
    .where(and(eq(scheduledJobs.status, "pending"), lte(scheduledJobs.runAt, now), eq(scheduledJobs.kind, "handover_timeout")))
    .limit(limit);
}
