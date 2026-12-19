// What the order screen says, without the screen. Pure.
import type { OrderDetailsDto, OrderStatus, ReorderDto } from "../../../shared/types";
import type { T, TextKey } from "../texts";
import { local, price } from "./format";

/** T-REORDER-DIFF from what has changed. */
export function reorderText(r: ReorderDto, t: T): string | null {
  if (r.soldOut.length === 0 && r.prices.length === 0 && r.added === r.of) return null;
  const parts = [
    ...r.soldOut.map((p) => t("reorder.sold_out", { product: local(p, "name", t.lang) })),
    ...r.prices.map((p) => t("reorder.price", { product: local(p, "name", t.lang), old: price(p.old, t.lang), new: price(p.new, t.lang) })),
  ];
  return [t("reorder.added", { n: r.added, m: r.of }), parts.length > 0 ? `${parts.join(", ")}.` : ""].join(" ").trim();
}

interface Step {
  key: TextKey;
  /** When it happened; null = not yet. */
  at: number | null;
}

/** Steps of the way; a cancelled or expired order ends with that. Pure. */
export function steps(o: Pick<OrderDetailsDto, "paymentMethod" | "createdAt" | "status" | "events">): Step[] {
  const at = (s: OrderStatus) => o.events.find((e) => e.status === s)?.at ?? null;
  const way: Step[] = [
    { key: "step.placed", at: o.createdAt },
    ...(o.paymentMethod === "online" ? [{ key: "step.paid" as const, at: at("new") }] : []),
    { key: "step.confirmed", at: at("confirmed") },
    { key: "step.shipped", at: at("shipped") },
    { key: "step.completed", at: at("completed") },
  ];
  if (o.status !== "cancelled" && o.status !== "expired") return way;
  return [...way.filter((s) => s.at !== null), { key: `status.${o.status}`, at: at(o.status) }];
}
