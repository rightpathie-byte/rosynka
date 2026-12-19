// What this minute has to do, asked in ONE cheap query: most minutes have nothing (JB-03). It may only say «yes» too
// often, never «no» wrongly: every part checks its own conditions again.
import { MINUTE_MS } from "../core/time";

/** No news from the webhook this long → we ask the provider ourselves. */
export const SILENCE_MS = 2 * MINUTE_MS;

export interface Due {
  messages: boolean;
  /** Orders whose time to pay is over. */
  unpaid: boolean;
  /** Invoices without news. */
  invoices: boolean;
  refunds: boolean;
}

/** The condition on refunds is word for word the one of its partial index in db/schema.ts. */
const QUERY = `select
  exists (select 1 from scheduled_jobs where status = 'pending' and run_at <= ?1) as messages,
  exists (select 1 from orders where status = 'pending_payment' and hold_until <= ?1) as unpaid,
  exists (select 1 from payments where status in ('created', 'processing') and updated_at <= ?2) as invoices,
  exists (select 1 from payments where refund_status in ('requested', 'processing')) as refunds`;

export async function whatIsDue(d1: D1Database, now: number): Promise<Due> {
  const row = await d1.prepare(QUERY).bind(now, now - SILENCE_MS).first<Record<keyof Due, number>>();
  return { messages: !!row?.messages, unpaid: !!row?.unpaid, invoices: !!row?.invoices, refunds: !!row?.refunds };
}
