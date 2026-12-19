// Who may move an order where (docs/02-prd.md §5, 08-payments.md §6.2). Pure.
import type { ErrorCode, OrderStatus } from "../../shared/types";

/** staff — owner or manager; system — payment, timeout. */
export type Actor = "buyer" | "staff" | "system";

const MOVES: Record<Actor, Partial<Record<OrderStatus, readonly OrderStatus[]>>> = {
  staff: {
    // F-A2: an unpaid order can be called off too.
    pending_payment: ["cancelled"],
    new: ["confirmed", "cancelled"],
    confirmed: ["shipped", "cancelled"],
    shipped: ["completed"],
  },
  // Until the manager confirms (OR-02).
  buyer: {
    pending_payment: ["cancelled"],
    new: ["cancelled"],
  },
  system: {
    pending_payment: ["new", "expired"],
    // The bank was late but the goods are still there (E-06).
    expired: ["new"],
  },
};

export function nextStatuses(from: OrderStatus, actor: Actor): readonly OrderStatus[] {
  return MOVES[actor][from] ?? [];
}

/** null = allowed, otherwise the API error code. */
export function checkMove(from: OrderStatus, to: OrderStatus, actor: Actor): ErrorCode | null {
  if (nextStatuses(from, actor).includes(to)) return null;
  return actor === "buyer" && to === "cancelled" ? "ORDER_NOT_CANCELLABLE" : "VALIDATION";
}
