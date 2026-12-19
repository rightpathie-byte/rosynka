// What happens to an order when its payment changes (08-payments §6–8). applyPaymentState is the only way a status of
// the provider gets into our data: the webhook, the poll of S-PAY-WAIT, the cron and the end of the hold all use it.
// People are told by the queue: the messages are written in the same batch as the change.
import type { SQL } from "drizzle-orm";
import { parseSettings, type Lang, type PaymentStateDto } from "../../shared/types";
import { ApiError, fail } from "../core/http/errors";
import { t } from "../core/i18n";
import { newId } from "../core/ids";
import { logError } from "../core/log";
import { paymentProvider, ProviderError, type PaymentProvider, type ProviderState } from "../core/pay/provider";
import { decide } from "../core/pay/state";
import { MINUTE_MS } from "../core/time";
import { rawBatch } from "../db/batch";
import type { Db } from "../db/client";
import { returnToCartSql } from "../db/repos/carts";
import { usePromoSql } from "../db/repos/content";
import { newsSql } from "../db/repos/jobs";
import { getOrder } from "../db/repos/orders";
import { claimCheck, closePaymentsSql, getPayment, invoiceFailed, movePaymentSql, PAYABLE, paymentMoved, paymentsOf, reserveInvoice, setInvoice, type PaymentChange } from "../db/repos/payments";
import { getTenant } from "../db/repos/tenants";
import type { Payment, Tenant } from "../db/schema";
import type { Env } from "../env";
import { moveOrder } from "./moveOrder";
import { dataSourceFor } from "./source";
import type { AdminOrder } from "./types";

export interface PayDeps {
  env: Env;
  db: Db;
  now: number;
  tz: string;
  /** null = online payments are not configured. */
  provider: PaymentProvider | null;
}

export const payDeps = (env: Env, db: Db, now: number): PayDeps => ({ env, db, now, tz: env.DEFAULT_TIMEZONE, provider: paymentProvider(env) });

/** A poll from S-PAY-WAIT asks the provider at most this often per payment (PAY-12). */
export const CHECK_INTERVAL_MS = 5_000;
/** The hold is over but the provider does not answer: wait this long, then release the goods anyway. */
const EXPIRE_PATIENCE_MS = 5 * MINUTE_MS;
/** Requests for one refund before a person has to do it. */
const MAX_REFUND_TRIES = 5;

const held = (o: AdminOrder, now: number) => o.status === "pending_payment" && (o.holdUntil ?? 0) > now;
const payable = (list: readonly Payment[]) => list.find((p) => PAYABLE.includes(p.status) && p.pageUrl);

// ── The buyer's side ─────────────────────────────────────────────────────────

/**
 * The page where the order can be paid: the open invoice, or a new one for the rest of the hold. The sum comes from
 * the order, never from the request. null = the provider gave no page.
 */
export async function openInvoice(deps: PayDeps, tenant: Tenant, order: AdminOrder, lang: Lang): Promise<string | null> {
  const { db, env, now, provider } = deps;
  if (!held(order, now)) fail("VALIDATION", { fields: ["status"] });
  const open = payable(await paymentsOf(db, tenant.id, order.id));
  if (open) return open.pageUrl;
  if (!provider) return null;
  const id = newId();
  if (!(await reserveInvoice(db, tenant.id, { id, orderId: order.id, provider: provider.id, amount: order.total }, now))) fail("RATE_LIMITED");
  const base = env.PUBLIC_URL.replace(/\/+$/, "");
  try {
    const invoice = await provider.createInvoice({
      paymentId: id,
      amountMinor: order.total,
      // Plain text for the bank: put together here, because t() escapes values for HTML.
      description: t(lang, "pay.purpose").replace("{order_no}", t(lang, "order.no", { no: order.no })).replace("{shop_name}", () => tenant.name),
      basket: order.items.map((i) => ({ name: lang === "uk" ? `${i.nameUk}, ${i.labelUk}` : `${i.nameEn}, ${i.labelEn}`, qty: i.qty, sumMinor: i.price, code: i.variantId })),
      redirectUrl: `${base}/pay/return?o=${encodeURIComponent(order.id)}&l=${lang}`,
      webhookUrl: `${base}/pay/${provider.id}/webhook`,
      validitySec: Math.ceil(((order.holdUntil ?? 0) - now) / 1000),
    });
    await setInvoice(db, tenant.id, id, invoice);
    return invoice.pageUrl;
  } catch (e) {
    await invoiceFailed(db, tenant.id, id, now);
    if (!(e instanceof ProviderError)) throw e;
    logError("pay", e);
    return null;
  }
}

/** S-PAY-WAIT asks every 3 s; the provider is asked only while there is something to learn. */
export async function paymentState(deps: PayDeps, tenant: Tenant, order: AdminOrder): Promise<PaymentStateDto> {
  const { db, now } = deps;
  let o = order;
  let list = await paymentsOf(db, tenant.id, o.id);
  if (o.status === "pending_payment") {
    const open = payable(list);
    let asked = false;
    if (!held(o, now)) {
      await expireOrder(deps, o); // the cron would do the same within a minute
      asked = true;
    } else if (open && deps.provider && (await claimCheck(db, tenant.id, open.id, CHECK_INTERVAL_MS, now))) {
      await checkPayment(deps, open);
      asked = true;
    }
    if (asked) [o, list] = [(await getOrder(db, tenant.id, o.id)) ?? o, await paymentsOf(db, tenant.id, o.id)];
  }
  const last = list[0];
  const failed = last && (last.status === "failure" || last.failureReason === "page") ? last : null;
  return {
    status: o.status,
    holdLeftMs: o.status === "pending_payment" ? Math.max(0, (o.holdUntil ?? 0) - now) : 0,
    payment: last?.status ?? null,
    failure: failed && (failed.failureReason ?? "declined"),
    failedAt: failed && (failed.providerModifiedAt ?? failed.updatedAt),
    pageUrl: held(o, now) ? (payable(list)?.pageUrl ?? null) : null,
    canPayOnDelivery: held(o, now) && parseSettings(tenant.settings).codEnabled,
  };
}

/** `open` — pages to close at the provider after the answer. «Змінити замовлення»: the unpaid order is cancelled, its goods and code are in the cart again. Paid this very moment → the paid order comes back. */
export async function backToCart(deps: PayDeps, tenant: Tenant, order: AdminOrder, byTgId: number): Promise<{ order: AdminOrder; open: Payment[] }> {
  const { db, now } = deps;
  const open = (await paymentsOf(db, tenant.id, order.id)).filter((p) => PAYABLE.includes(p.status));
  for (const p of open) await checkPayment(deps, p);
  const fresh = (await getOrder(db, tenant.id, order.id)) ?? fail("NOT_FOUND");
  if (fresh.status !== "pending_payment") return { order: fresh, open: [] };
  const moved = await moveOrder(db, tenant, fresh, "cancelled", {
    actor: "buyer",
    byTgId,
    now,
    tz: deps.tz,
    cancelReason: "request",
    extra: [...closePaymentsSql(tenant.id, order.id, now), ...returnToCartSql(tenant.id, order.customerId, order.id, order.promoCode, now)],
  });
  return { order: moved, open };
}

/** «Оплатити при отриманні» instead of the card (PAY-13). Paid this very moment → the paid order comes back. */
export async function payOnDelivery(deps: PayDeps, tenant: Tenant, order: AdminOrder, byTgId: number): Promise<AdminOrder> {
  const { db, now } = deps;
  if (!held(order, now) || !parseSettings(tenant.settings).codEnabled) fail("VALIDATION", { fields: ["payment"] });
  const open = (await paymentsOf(db, tenant.id, order.id)).filter((p) => PAYABLE.includes(p.status));
  for (const p of open) await checkPayment(deps, p);
  const fresh = (await getOrder(db, tenant.id, order.id)) ?? fail("NOT_FOUND");
  if (fresh.status !== "pending_payment") return fresh;
  const moved = await moveOrder(db, tenant, fresh, "new", {
    actor: "system",
    byTgId,
    now,
    tz: deps.tz,
    method: "cod",
    extra: [...closePaymentsSql(tenant.id, order.id, now), ...(await promoSql(deps, tenant, fresh))],
  });
  await closeInvoices(deps, open);
  return moved;
}

// ── A status of the provider → payment and order ─────────────────────────────

/** The promo code counts when the order becomes `new`, whatever its limit is by then (PM-07, PM-08). */
async function promoSql(deps: PayDeps, tenant: Tenant, order: AdminOrder): Promise<SQL[]> {
  if (!order.promoCode) return [];
  const promo = (await dataSourceFor(deps.db, tenant, deps.now, deps.tz).promos(tenant)).find((p) => p.code === order.promoCode);
  return promo ? usePromoSql(tenant.id, promo.code, promo.id, order.customerId, order.id, deps.now) : [];
}

const change = (deps: PayDeps, p: Payment, set: PaymentChange, extra: readonly SQL[] = []) => rawBatch(deps.db, [...movePaymentSql(p.tenantId, p, set, deps.now), ...extra]);

export async function applyPaymentState(deps: PayDeps, payment: Payment, state: ProviderState): Promise<void> {
  let p = payment;
  for (let attempt = 1; ; attempt++) {
    try {
      return await applyOnce(deps, p, state);
    } catch (e) {
      // Somebody changed the payment or the order between our reading and writing: look again.
      const raced = paymentMoved(e) || (e instanceof ApiError && e.code === "VERSION_CONFLICT");
      if (!raced || attempt === 3) throw e;
      p = (await getPayment(deps.db, p.tenantId, p.id)) ?? p;
    }
  }
}

async function applyOnce(deps: PayDeps, p: Payment, state: ProviderState): Promise<void> {
  const { db, now, tz } = deps;
  const d = decide({ status: p.status, amountMinor: p.amount, refundedMinor: p.refunded, providerModifiedAt: p.providerModifiedAt }, state);
  const at = { providerModifiedAt: state.modifiedAt };

  if (d.do === "ignore") {
    if (d.why === "not-allowed") logError("pay", new Error(`ignored change ${p.status} → ${state.status}`));
    if (state.status === "failure" && p.status === "failure" && state.modifiedAt > (p.providerModifiedAt ?? 0)) {
      await change(deps, p, { failureReason: state.failure ?? "declined", ...at }); // refused once more on the same page
      return;
    }
    return d.why === "stale" ? undefined : refundNews(deps, p, state);
  }
  if (d.do === "refunded") {
    if (refundOpen(p)) return refundNews(deps, p, state);
    await change(deps, p, { refunded: d.refundedMinor, ...at }); // a part given back in the bank's dashboard
    return;
  }
  if (d.do === "mismatch") {
    logError("pay", new Error(`ALARM: paid ${state.amountMinor} (${state.ccy}), expected ${p.amount}`));
    await change(deps, p, { status: "failure", failureReason: "declined", ...at }, newsSql(p.tenantId, p.orderId, { team: "mismatch" }, now));
    return;
  }
  if (d.to === "reversed") {
    await change(deps, p, { status: "reversed", refunded: p.amount, refundStatus: "done", ...at }, newsSql(p.tenantId, p.orderId, { buyer: "refunded" }, now));
    return;
  }
  if (d.to !== "success") {
    await change(deps, p, { status: d.to, ...(d.to === "failure" ? { failureReason: state.failure ?? "declined" } : {}), ...at });
    return;
  }

  const [order, tenant] = await Promise.all([getOrder(db, p.tenantId, p.orderId), getTenant(db, p.tenantId)]);
  if (!order || !tenant) return; // the demo sandbox is gone
  const paid: PaymentChange = { status: "success", failureReason: null, ...at };
  let soldOut = false;
  if (order.status === "pending_payment" || order.status === "expired") {
    try {
      await moveOrder(db, tenant, order, "new", { actor: "system", byTgId: null, now, tz, extra: [...movePaymentSql(p.tenantId, p, paid, now), ...(await promoSql(deps, tenant, order))] });
      return;
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== "OUT_OF_STOCK") throw e;
      soldOut = true; // the hold was over and the goods are gone (E-06)
    }
  }
  // The money bought nothing (sold out, cancelled, changed to payment on delivery): back it goes.
  const refundExtRef = `rf_${p.id}_1`;
  await change(deps, p, { ...paid, refundStatus: "requested", refundExtRef }, soldOut ? newsSql(p.tenantId, p.orderId, { buyer: "too_late" }, now) : []);
  await sendRefund(deps, { ...p, status: "success", refundStatus: "requested", refundExtRef });
}

/** Asks the provider and applies the answer. false = no answer: try again later. */
export async function checkPayment(deps: PayDeps, p: Payment): Promise<boolean> {
  if (!deps.provider || !p.invoiceId) return true;
  let state: ProviderState;
  try {
    state = await deps.provider.getStatus(p.invoiceId);
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    if (e.status !== 429) logError("pay", e);
    return false;
  }
  await applyPaymentState(deps, p, state);
  return true;
}

// ── Orders nobody is going to pay ────────────────────────────────────────────

/** Closes the pages at the provider. If one is paid this very second, its webhook decides. */
export async function closeInvoices(deps: PayDeps, list: readonly Payment[]): Promise<void> {
  for (const p of list) {
    if (!deps.provider || !p.invoiceId) continue;
    try {
      await deps.provider.cancelInvoice(p.invoiceId);
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      // 400, 404: already paid or run out at the bank. Otherwise it lives no longer than the hold anyway.
      if (e.status !== 400 && e.status !== 404) logError("pay", e);
    }
  }
}

/** The hold is over (PAY-08): the provider is asked first, only an unpaid order is released. */
export async function expireOrder(deps: PayDeps, order: AdminOrder): Promise<void> {
  const { db, now } = deps;
  if (order.status !== "pending_payment" || held(order, now)) return;
  const tenantId = order.tenantId;
  const open = (await paymentsOf(db, tenantId, order.id)).filter((p) => PAYABLE.includes(p.status));
  for (const p of open) {
    if (!(await checkPayment(deps, p)) && now - (order.holdUntil ?? 0) < EXPIRE_PATIENCE_MS) return; // in a minute again
  }
  const [fresh, tenant] = await Promise.all([open.length > 0 ? getOrder(db, tenantId, order.id) : order, getTenant(db, tenantId)]);
  if (fresh?.status !== "pending_payment" || !tenant) return;
  try {
    await moveOrder(db, tenant, fresh, "expired", {
      actor: "system",
      byTgId: null,
      now,
      tz: deps.tz,
      extra: [...closePaymentsSql(tenantId, order.id, now), ...returnToCartSql(tenantId, order.customerId, order.id, order.promoCode, now)],
    });
  } catch (e) {
    if (e instanceof ApiError && e.code === "VERSION_CONFLICT") return; // paid, cancelled or released by a parallel run
    throw e;
  }
  await closeInvoices(deps, open);
}

/** After any cancellation: closes unpaid invoices and sends the refund that the cancel batch has asked for. */
export async function settleCancelled(deps: PayDeps, order: Pick<AdminOrder, "id" | "tenantId">): Promise<void> {
  const list = await paymentsOf(deps.db, order.tenantId, order.id);
  const open = list.filter((p) => PAYABLE.includes(p.status));
  if (open.length > 0) {
    await rawBatch(deps.db, closePaymentsSql(order.tenantId, order.id, deps.now));
    await closeInvoices(deps, open);
  }
  for (const p of list) if (p.refundStatus === "requested") await sendRefund(deps, p);
}

// ── Refunds (§8) ─────────────────────────────────────────────────────────────

const refundOpen = (p: Payment) => p.refundStatus === "processing" || p.refundStatus === "requested";

/** A parallel webhook or run has already written the same news. */
async function unlessMoved(work: Promise<unknown>): Promise<void> {
  try {
    await work;
  } catch (e) {
    if (!paymentMoved(e)) throw e;
  }
}

const refundDone = (deps: PayDeps, p: Payment) =>
  unlessMoved(change(deps, p, { refundStatus: "done", refunded: p.amount }, newsSql(p.tenantId, p.orderId, { buyer: "refunded" }, deps.now)));

function refundFailed(deps: PayDeps, p: Payment): Promise<void> {
  logError("pay", new Error(`refund failed: ${p.id}`));
  return unlessMoved(change(deps, p, { refundStatus: "failed" }, newsSql(p.tenantId, p.orderId, { team: "refund_failed" }, deps.now)));
}

/** Our refund, as the provider sees it now. */
async function refundNews(deps: PayDeps, p: Payment, state: ProviderState): Promise<void> {
  if (!refundOpen(p)) return;
  const ours = state.refunds.find((r) => r.extRef === p.refundExtRef);
  if (state.status === "reversed" || ours?.status === "success" || (state.status === "success" && state.finalAmountMinor === 0)) return refundDone(deps, p);
  if (ours?.status === "failure") return refundFailed(deps, p);
}

/** Calls the provider for a payment in `requested`. Only the one who made or retook the request may (PAY-10). */
async function sendRefund(deps: PayDeps, p: Payment): Promise<void> {
  if (!deps.provider || !p.invoiceId || !p.refundExtRef) return refundFailed(deps, p);
  try {
    const { status } = await deps.provider.refund(p.invoiceId, p.amount - p.refunded, p.refundExtRef);
    if (status === "failure") return await refundFailed(deps, p);
    if (status === "success") return await refundDone(deps, p);
    await unlessMoved(change(deps, p, { refundStatus: "processing" }));
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    logError("pay", e);
    if (!e.temporary) await refundFailed(deps, p); // no answer: the cron asks and repeats
  }
}

/** Cron: where is our refund? A request that never reached the provider is sent again — after asking, never blindly. */
export async function checkRefund(deps: PayDeps, payment: Payment): Promise<void> {
  if (!(await claimCheck(deps.db, payment.tenantId, payment.id, MINUTE_MS, deps.now))) return;
  if (!deps.provider || !payment.invoiceId) return refundFailed(deps, payment);
  let state: ProviderState;
  try {
    state = await deps.provider.getStatus(payment.invoiceId);
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    if (e.status !== 429) logError("pay", e);
    return;
  }
  await applyPaymentState(deps, payment, state);
  const known = state.status === "reversed" || state.refunds.some((r) => r.extRef === payment.refundExtRef);
  if (payment.refundStatus !== "requested" || known) return;
  const n = Number(/_(\d+)$/.exec(payment.refundExtRef ?? "")?.[1] ?? 1) + 1;
  const p = await getPayment(deps.db, payment.tenantId, payment.id);
  if (p?.refundStatus !== "requested") return;
  if (n > MAX_REFUND_TRIES) return refundFailed(deps, p);
  const refundExtRef = `rf_${p.id}_${n}`;
  try {
    await change(deps, p, { refundExtRef });
  } catch (e) {
    if (paymentMoved(e)) return;
    throw e;
  }
  await sendRefund(deps, { ...p, refundExtRef });
}
