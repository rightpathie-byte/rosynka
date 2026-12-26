// What the every-minute cron does, the most urgent first: payments, then messages. One part failing does not stop the
// others; what does not fit into the run's subrequests waits a minute.
import { countingD1, countingProvider, fits, type Counter } from "../core/jobs/budget";
import { logError } from "../core/log";
import { MINUTE_MS } from "../core/time";
import { checkPayment, checkRefund, expireOrder, payDeps } from "../data/payments";
import { getDb } from "../db/client";
import { getOrder, unpaidOrders } from "../db/repos/orders";
import { claimCheck, openRefunds, staleInvoices } from "../db/repos/payments";
import type { Env } from "../env";
import { sendBroadcasts } from "../bot/broadcast";
import { endLateHandovers } from "../bot/handover";
import { sendDueMessages } from "../bot/notify";
import { remindCarts } from "../bot/cartRemind";
import { cleanDemo, idleBefore } from "./jobs/demoCleanup";
import { devReport, reportDay } from "./jobs/devReport";
import { syncSheets } from "./jobs/sheets";
import { SILENCE_MS, whatIsDue, type Due } from "./due";

/** Calls to the provider per run and kind (PAY-12). */
export const MAX_CHECKS = 5;
/** The dearest outcome of one payment: asked, sold out, sent back. */
const PAYMENT_COST = 18;

export async function runScheduled(env: Env, now: number, counter: Counter = { n: 0 }): Promise<void> {
  const part = async (kind: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      logError("cron", e, { kind });
    }
  };
  let due: Due;
  try {
    counter.n++;
    due = await whatIsDue(env.DB, now, reportDay(env, now), idleBefore(env, now));
  } catch (e) {
    return logError("cron", e, { kind: "due" }); // the database does not answer: in a minute again
  }
  if (!Object.values(due).some(Boolean)) return;

  const db = getDb(countingD1(env.DB, counter));
  const deps = payDeps(env, db, now);
  if (deps.provider) deps.provider = countingProvider(deps.provider, counter);
  const each = async <T>(list: readonly T[], run: (x: T) => Promise<void>) => {
    for (const x of list) {
      if (!fits(counter, PAYMENT_COST)) return;
      await part("payment", () => run(x));
    }
  };
  if (due.unpaid) {
    await part("expire", async () =>
      each(await unpaidOrders(db, now, MAX_CHECKS), async ({ id, tenantId }) => {
        const order = await getOrder(db, tenantId, id);
        if (order) await expireOrder(deps, order);
      }),
    );
  }
  if (due.invoices && deps.provider) {
    await part("invoices", async () =>
      each(await staleInvoices(db, now - SILENCE_MS, MAX_CHECKS), async (p) => {
        if (await claimCheck(db, p.tenantId, p.id, MINUTE_MS, now)) await checkPayment(deps, p);
      }),
    );
  }
  if (due.refunds) await part("refunds", async () => each(await openRefunds(db, now - SILENCE_MS, MAX_CHECKS), (p) => checkRefund(deps, p)));
  // The parts above change orders, and the news goes out in the same minute.
  await part("messages", () => sendDueMessages(env, db, now, counter));
  if (due.messages) await part("handover", () => endLateHandovers(env, db, now, counter));
  if (due.messages) await part("sheets", () => syncSheets(env, db, now, counter));
  if (due.report) await part("report", () => devReport(env, db, now, counter));
  if (due.carts) await part("carts", () => remindCarts(env, db, now, counter));
  // Last: news of the shop can wait, orders can not.
  if (due.messages) await part("broadcast", () => sendBroadcasts(env, db, now, counter));
  if (due.idle) await part("cleanup", () => cleanDemo(env, db, now, counter));
}
