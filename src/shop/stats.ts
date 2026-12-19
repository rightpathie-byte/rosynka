// Numbers of the shop for a period (A-08). Pure. Stage 7 adds the days, the top products and Mia.
import type { OrderStatus } from "../../shared/constants";

/** An order that has been taken: paid by card, or to be paid on delivery, and not cancelled. */
const COUNTED: readonly OrderStatus[] = ["new", "confirmed", "shipped", "completed"];

export interface Summary {
  orders: number;
  /** Kopiyky. */
  revenue: number;
  average: number;
}

export function summary(orders: readonly { status: OrderStatus; total: number }[]): Summary {
  const taken = orders.filter((o) => COUNTED.includes(o.status));
  const revenue = taken.reduce((sum, o) => sum + o.total, 0);
  // Whole hryvnias: nobody needs an average to the kopiyka.
  return { orders: taken.length, revenue, average: taken.length > 0 ? Math.round(revenue / taken.length / 100) * 100 : 0 };
}
