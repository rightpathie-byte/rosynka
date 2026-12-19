// POST /pay/mono/webhook (08-payments §7). The order of the steps matters — do not move them.
import type { Context } from "hono";
import { tellAbout } from "../bot/notify";
import { clock } from "../core/clock";
import { logError } from "../core/log";
import { ProviderError } from "../core/pay/provider";
import { applyPaymentState, payDeps } from "../data/payments";
import { getDb } from "../db/client";
import { findPaymentByInvoice, forgetEvent, rememberEvent } from "../db/repos/payments";
import type { Env } from "../env";
import { afterwards } from "./context";

export async function payWebhook(c: Context<{ Bindings: Env }>): Promise<Response> {
  const db = getDb(c.env.DB);
  const deps = payDeps(c.env, db, clock.now());
  const { provider } = deps;
  if (!provider || provider.id !== c.req.param("provider")) return c.text("not found", 404);

  // 1. The body as text: the signature covers these exact bytes. 2. The signature. 3. Parsing.
  const body = await c.req.text();
  let parsed: Awaited<ReturnType<typeof provider.parseWebhook>>;
  try {
    parsed = await provider.parseWebhook(body, c.req.raw.headers);
  } catch (e) {
    logError("pay", e, { kind: "webhook" });
    // No key right now → an error, so that the provider repeats. Signed, but not an invoice → nothing to repeat.
    return e instanceof ProviderError && e.temporary ? c.text("try later", 503) : c.text("ok");
  }
  if (!parsed.ok) {
    logError("pay", new Error("webhook: invalid signature"));
    return c.text("invalid signature", 401);
  }
  const { state } = parsed;
  const payment = await findPaymentByInvoice(db, provider.id, state.providerInvoiceId);
  if (!payment) {
    // News about a page we have not saved yet comes with the next check; money without an invoice is an alarm.
    if (state.status === "success") logError("pay", new Error(`webhook: unknown invoice ${state.providerInvoiceId}`));
    return c.text("ok");
  }

  // 4. Idempotency.
  const event = { provider: provider.id, invoiceId: state.providerInvoiceId, modifiedAt: state.modifiedAt, status: state.status, receivedAt: deps.now };
  if (!(await rememberEvent(db, event))) return c.text("ok");
  try {
    // 5. Older than what we know, 6. the sum, 7. the change itself — shared with the reconciliation.
    await applyPaymentState(deps, payment, state);
  } catch (e) {
    logError("pay", e, { kind: "webhook" });
    await forgetEvent(db, event); // the provider's retry must not be taken for a repeat
    return c.text("error", 500);
  }
  // 8. 200 at once; Telegram messages go after it.
  await afterwards(c, tellAbout(c.env, db, { id: payment.orderId, tenantId: payment.tenantId }, deps.now));
  return c.text("ok");
}
