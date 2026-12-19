// S-ADM-ORDERS (F-A2): tabs by status, search, the latest first.
import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { OrderStatus } from "../../../../shared/constants";
import { useAdminOrders } from "../../api/admin";
import { Button } from "../../components/Button";
import { Chip, ChipLine } from "../../components/Chip";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { StatusPill } from "../../components/StatusPill";
import { dateTime, price } from "../../lib/format";
import { go } from "../../lib/nav";
import { createStore } from "../../lib/store";
import { useT } from "../../texts";

const TABS = ["new", "confirmed", "shipped", "completed", "cancelled", "pending_payment"] as const;
type Tab = (typeof TABS)[number];
/** Outside the screen: the same tab and search after an order has been looked at. */
export const ordersTab = createStore<Tab>("new");
const queryStore = createStore("");
const TYPING_MS = 300;

export function AdminOrders() {
  const t = useT();
  const tab = ordersTab.use();
  const typed = queryStore.use();
  const [q, setQ] = useState(typed.trim());
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const orders = useAdminOrders(tab, q);
  const counts = orders.data?.pages[0]?.counts;
  const count = (s: Tab): number => (counts?.[s] ?? 0) + (s === "cancelled" ? (counts?.["expired" satisfies OrderStatus] ?? 0) : 0);
  return (
    <Screen tab title={t("adm.tab.orders")}>
      <label className="mb-3 flex h-12 items-center gap-2.5 rounded-md border border-border bg-surface pl-4 focus-within:border-accent">
        <Search size={18} strokeWidth={1.75} className="text-text-2" aria-hidden="true" />
        <input
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          maxLength={60}
          aria-label={t("adm.orders.search")}
          placeholder={t("adm.orders.search")}
          className="t-input h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-2"
          value={typed}
          onChange={(e) => queryStore.set(e.target.value)}
        />
        {typed && (
          <button type="button" aria-label={t("search.clear")} className="flex size-12 items-center justify-center text-text-2" onClick={() => queryStore.set("")}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </label>
      <div className="mb-4">
        <ChipLine>
          {TABS.map((s) => (
            <Chip
              key={s}
              on={!q && tab === s}
              onClick={() => {
                queryStore.set("");
                setQ("");
                ordersTab.set(s);
              }}
            >
              {count(s) > 0 ? `${t(`adm.orders.${s}`)} · ${count(s)}` : t(`adm.orders.${s}`)}
            </Chip>
          ))}
        </ChipLine>
      </div>
      <Load query={orders} skeleton={<RowsSkeleton n={5} className="h-[76px]" />}>
        {({ pages }) => {
          const list = pages.flatMap((p) => p.orders);
          if (list.length === 0) return <Empty title={t(q ? "co.no_match" : "adm.empty")} />;
          return (
            <>
              <ul className="overflow-hidden rounded-lg bg-surface">
                {list.map((o) => (
                  <li key={o.id} className="border-b border-border last:border-0">
                    <button type="button" onClick={() => go(`/admin/orders/${o.id}`)} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left">
                      <span className="min-w-0">
                        <span className="t-strong block truncate">
                          {t("order.no", { no: o.no })} · {o.contactName}
                        </span>
                        <span className="t-small mt-1 block text-text-2">{dateTime(o.createdAt, t.lang)}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="t-strong tabular-nums">{price(o.total, t.lang)}</span>
                        <StatusPill status={o.status} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {orders.hasNextPage && (
                <Button block look="plain" className="mt-3" loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
                  {t("adm.more")}
                </Button>
              )}
            </>
          );
        }}
      </Load>
    </Screen>
  );
}
