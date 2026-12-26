// Numbers of the shop for a period (A-08). Pure.
import type { OrderStatus } from "../../shared/constants";
import type { StatsDto } from "../../shared/types";
import type { StatsInputs } from "../data/types";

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

const TOP = 5;

/** `dates` — the days of the period, one after another; `dayOf` — the shop's day of a moment. */
export function shopStats({ orders, items, dialogs }: StatsInputs, dates: readonly string[], dayOf: (ms: number) => string): StatsDto {
  const taken = orders.filter((o) => COUNTED.includes(o.status));
  const days = new Map(dates.map((date) => [date, { date, revenue: 0, orders: 0 }]));
  for (const o of taken) {
    const day = days.get(dayOf(o.createdAt));
    if (day) {
      day.revenue += o.total;
      day.orders++;
    }
  }
  const ids = new Set(taken.map((o) => o.id));
  const products = new Map<string, StatsDto["top"][number]>();
  // The newest order comes last, and its name of the product wins.
  for (const i of items) {
    if (!ids.has(i.orderId)) continue;
    const p = products.get(i.productId);
    products.set(i.productId, { productId: i.productId, nameUk: i.nameUk, nameEn: i.nameEn, qty: (p?.qty ?? 0) + i.qty, revenue: (p?.revenue ?? 0) + i.qty * i.price });
  }
  const share = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  return {
    ...summary(orders),
    online: share(taken.filter((o) => o.paymentMethod === "online").length, taken.length),
    days: [...days.values()],
    top: [...products.values()].sort((a, b) => b.revenue - a.revenue || b.qty - a.qty).slice(0, TOP),
    mia: { dialogs: dialogs.total, handed: share(dialogs.handedOver, dialogs.total) },
  };
}
