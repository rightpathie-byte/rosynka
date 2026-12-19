import type { OrderStatus } from "../../../shared/constants";
import { useT } from "../texts";

const LOOK: Record<OrderStatus, string> = {
  pending_payment: "bg-surface-2 text-warning",
  new: "bg-accent-soft text-on-accent-soft",
  confirmed: "bg-accent-soft text-on-accent-soft",
  shipped: "bg-accent text-on-accent",
  completed: "bg-surface-2 text-success",
  cancelled: "bg-surface-2 text-text-2",
  expired: "bg-surface-2 text-text-2",
};

export function StatusPill({ status }: { status: OrderStatus }) {
  const t = useT();
  return <span className={`t-caption shrink-0 rounded-md px-2.5 py-1 whitespace-nowrap ${LOOK[status]}`}>{t(`status.${status}`)}</span>;
}
