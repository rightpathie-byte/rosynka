// The visitor's changes to synthetic orders: one row of demo_overrides per order, nothing else (06-architecture §5).
import type { OrderStatus } from "../../shared/types";
import { fail } from "../core/http/errors";
import type { Db } from "../db/client";
import { putOverride } from "../db/repos/demo";
import { checkMove } from "../shop/orderStatus";
import type { AdminOrder } from "./types";

export interface OrderOverride {
  status: OrderStatus;
  version: number;
  updatedAt: number;
  ttn?: string | null;
  cancelReason?: string | null;
  /** The status the order was born with. */
  born: OrderStatus;
  /** What the visitor has done, after the steps the order was born with. */
  events: { status: OrderStatus; at: number }[];
}

export const withOverride = (o: AdminOrder, change: OrderOverride | undefined): AdminOrder => (change ? { ...o, status: change.status, version: change.version, updatedAt: change.updatedAt, ttn: change.ttn ?? o.ttn, cancelReason: change.cancelReason ?? o.cancelReason } : o);

/** There is no buyer to write to, no goods to return and no money to send back. */
export async function moveSynthetic(db: Db, tenantId: string, order: AdminOrder, before: OrderOverride | undefined, to: OrderStatus, o: { now: number; ttn?: string; cancelReason?: string | null }): Promise<{ order: AdminOrder; change: OrderOverride }> {
  const refusal = checkMove(order.status, to, "staff");
  if (refusal) fail(refusal);
  const change: OrderOverride = { born: before?.born ?? order.status, status: to, version: order.version + 1, updatedAt: o.now, ttn: o.ttn ?? before?.ttn, cancelReason: o.cancelReason, events: [...(before?.events ?? []), { status: to, at: o.now }] };
  if (!(await putOverride(db, tenantId, order.id, change, order.version, o.now))) fail("VERSION_CONFLICT");
  return { order: withOverride(order, change), change };
}
