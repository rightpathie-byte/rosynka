// Stock rules (S-02, docs/08-payments.md §6.2). Pure. The last word is the database's: CHECK (reserved <= stock).
import { LOW_STOCK, type OrderStatus } from "../../shared/constants";

export interface StockLevel {
  stock: number;
  reserved: number;
}

/** What can be sold now: pieces held by unpaid orders are not. */
export function available({ stock, reserved }: StockLevel): number {
  return Math.max(0, stock - reserved);
}

export type Availability = { state: "in_stock" } | { state: "low"; left: number } | { state: "sold_out" };

/** «Є в наявності» · «Залишилось N» · «Закінчився». */
export function availability(level: StockLevel): Availability {
  const left = available(level);
  if (left === 0) return { state: "sold_out" };
  return left <= LOW_STOCK ? { state: "low", left } : { state: "in_stock" };
}

/**
 * What an order does to the stock:
 * - reserve — online order made, the payment is awaited;
 * - release — it expired or was cancelled unpaid;
 * - pay — it was paid: the held pieces are sold;
 * - sell — payment on delivery: sold at once;
 * - restock — a sold order was cancelled.
 */
export type StockMove = "reserve" | "release" | "pay" | "sell" | "restock";

const PER_PIECE: Record<StockMove, StockLevel> = {
  reserve: { stock: 0, reserved: 1 },
  release: { stock: 0, reserved: -1 },
  pay: { stock: -1, reserved: -1 },
  sell: { stock: -1, reserved: 0 },
  restock: { stock: 1, reserved: 0 },
};

/** What happens to the goods when an order's status changes; null = nothing. */
export function stockMoveOf(from: OrderStatus, to: OrderStatus): StockMove | null {
  if (from === "pending_payment") return to === "new" ? "pay" : to === "expired" || to === "cancelled" ? "release" : null;
  if (from === "expired" && to === "new") return "sell";
  if (to === "cancelled" && (from === "new" || from === "confirmed")) return "restock";
  return null;
}

/** Change of both numbers for `qty` pieces. */
export function stockDelta(move: StockMove, qty: number): StockLevel {
  const d = PER_PIECE[move];
  return { stock: d.stock * qty, reserved: d.reserved * qty };
}

export interface Shortage {
  variantId: string;
  wanted: number;
  available: number;
}

/** Lines that can't be bought now (OUT_OF_STOCK details, E-01). A variant that is gone counts as 0. */
export function shortages(lines: readonly { variantId: string; qty: number }[], levels: ReadonlyMap<string, StockLevel>): Shortage[] {
  return lines.flatMap(({ variantId, qty }) => {
    const level = levels.get(variantId);
    const left = level ? available(level) : 0;
    return left < qty ? [{ variantId, wanted: qty, available: left }] : [];
  });
}
