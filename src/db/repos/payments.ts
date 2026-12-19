// Invoices of orders, refunds and the cron's questions about them (08-payments). Every change is conditional on the
// status we saw, so two webhooks (or a webhook and a poll) can meet safely.
import { and, desc, eq, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { PaymentFailure, PaymentStatus } from "../../../shared/types";
import { rawBatch } from "../batch";
import type { Db } from "../client";
import { paymentEvents, payments, type Payment } from "../schema";

/** The buyer can still pay such an invoice (`failure`: another try on the same page). */
export const PAYABLE: readonly PaymentStatus[] = ["created", "processing", "failure"];
/** 08-payments §13. */
export const MAX_INVOICES = 5;
export const INVOICE_INTERVAL_MS = 10_000;

/** The newest first. */
export async function paymentsOf(db: Db, tenantId: string, orderId: string): Promise<Payment[]> {
  return db.select().from(payments).where(and(eq(payments.tenantId, tenantId), eq(payments.orderId, orderId))).orderBy(desc(payments.createdAt));
}

export async function getPayment(db: Db, tenantId: string, id: string): Promise<Payment | null> {
  return (await db.select().from(payments).where(and(eq(payments.tenantId, tenantId), eq(payments.id, id))).get()) ?? null;
}

/** The row goes first, the invoice after it. false = too often or too many (08-payments §13). */
export async function reserveInvoice(db: Db, tenantId: string, p: { id: string; orderId: string; provider: string; amount: number }, now: number): Promise<boolean> {
  const [r] = await rawBatch(db, [
    sql`insert into payments (id, tenant_id, order_id, provider, status, amount, refunded, created_at, updated_at)
      select ${p.id}, ${tenantId}, ${p.orderId}, ${p.provider}, 'created', ${p.amount}, 0, ${now}, ${now}
      where (select count(*) from payments where order_id = ${p.orderId}) < ${MAX_INVOICES}
        and not exists (select 1 from payments where order_id = ${p.orderId} and created_at > ${now - INVOICE_INTERVAL_MS})`,
  ]);
  return r?.meta.changes === 1;
}

export async function setInvoice(db: Db, tenantId: string, id: string, invoice: { providerInvoiceId: string; pageUrl: string }): Promise<void> {
  await db.update(payments).set({ invoiceId: invoice.providerInvoiceId, pageUrl: invoice.pageUrl }).where(and(eq(payments.tenantId, tenantId), eq(payments.id, id)));
}

/** The provider did not give a page: the row stays and counts towards the limit. */
export async function invoiceFailed(db: Db, tenantId: string, id: string, now: number): Promise<void> {
  await db.update(payments).set({ status: "expired", failureReason: "page", updatedAt: now }).where(and(eq(payments.tenantId, tenantId), eq(payments.id, id)));
}

export interface PaymentChange {
  status?: PaymentStatus;
  failureReason?: PaymentFailure | null;
  providerModifiedAt?: number;
  refunded?: number;
  refundStatus?: Payment["refundStatus"];
  refundExtRef?: string;
}

/** A change of a payment for one batch; if it is not as we saw it, the batch stops on NULL in a NOT NULL column. */
export function movePaymentSql(tenantId: string, p: Payment, change: PaymentChange, now: number): SQL[] {
  const n = { ...p, ...change };
  return [
    sql`update payments set status = null where id = ${p.id} and tenant_id = ${tenantId} and (status <> ${p.status} or refund_status is not ${p.refundStatus} or refund_ext_ref is not ${p.refundExtRef})`,
    sql`update payments set status = ${n.status}, failure_reason = ${n.failureReason}, provider_modified_at = ${n.providerModifiedAt}, refunded = ${n.refunded},
      refund_status = ${n.refundStatus}, refund_ext_ref = ${n.refundExtRef}, updated_at = ${now} where id = ${p.id} and tenant_id = ${tenantId}`,
  ];
}

/** Why a batch with movePaymentSql was rolled back: a parallel webhook or check was faster. */
export function paymentMoved(e: unknown): boolean {
  const text = e instanceof Error ? `${e.message} ${e.cause instanceof Error ? e.cause.message : ""}` : String(e);
  return text.includes("NOT NULL constraint failed: payments.status");
}

/** Cancelled: what was paid has to go back. Once: only a payment with no refund yet (PAY-10). */
export function requestRefundSql(tenantId: string, orderId: string, now: number): SQL[] {
  return [
    sql`update payments set refund_status = 'requested', refund_ext_ref = 'rf_' || id || '_1', updated_at = ${now}
      where order_id = ${orderId} and tenant_id = ${tenantId} and status = 'success' and refund_status is null`,
  ];
}

/** Nobody is to pay these invoices any more. */
export function closePaymentsSql(tenantId: string, orderId: string, now: number): SQL[] {
  return [sql`update payments set status = 'expired', updated_at = ${now} where order_id = ${orderId} and tenant_id = ${tenantId} and status in ('created', 'processing', 'failure')`];
}

/** May the provider be asked about this payment now? At most once per `interval`, whoever asks (PAY-12). */
export async function claimCheck(db: Db, tenantId: string, id: string, interval: number, now: number): Promise<boolean> {
  const r = await db
    .update(payments)
    .set({ checkedAt: now })
    .where(and(eq(payments.tenantId, tenantId), eq(payments.id, id), or(isNull(payments.checkedAt), lte(payments.checkedAt, now - interval))))
    .run();
  return r.meta.changes === 1;
}

// ── Across all shops: webhook and cron ───────────────────────────────────────

export async function findPaymentByInvoice(db: Db, provider: string, invoiceId: string): Promise<Payment | null> {
  return (await db.select().from(payments).where(and(eq(payments.provider, provider), eq(payments.invoiceId, invoiceId))).get()) ?? null;
}

type Event = typeof paymentEvents.$inferInsert;

/** false = this very event has already been here. */
export async function rememberEvent(db: Db, e: Event): Promise<boolean> {
  return (await db.insert(paymentEvents).values(e).onConflictDoNothing().run()).meta.changes === 1;
}

export async function forgetEvent(db: Db, e: Event): Promise<void> {
  await db
    .delete(paymentEvents)
    .where(and(eq(paymentEvents.provider, e.provider), eq(paymentEvents.invoiceId, e.invoiceId), eq(paymentEvents.modifiedAt, e.modifiedAt), eq(paymentEvents.status, e.status)));
}

/** Invoices with no news for a while, the longest unasked first. */
export async function staleInvoices(db: Db, before: number, limit: number): Promise<Payment[]> {
  return db
    .select()
    .from(payments)
    .where(and(inArray(payments.status, ["created", "processing"]), lte(payments.updatedAt, before)))
    .orderBy(payments.checkedAt)
    .limit(limit);
}

export async function openRefunds(db: Db, before: number, limit: number): Promise<Payment[]> {
  return db
    .select()
    .from(payments)
    .where(and(sql`refund_status in ('requested', 'processing')`, lte(payments.updatedAt, before)))
    .orderBy(payments.checkedAt)
    .limit(limit);
}
