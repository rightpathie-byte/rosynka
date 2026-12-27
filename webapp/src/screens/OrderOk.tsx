// S-ORDER-OK (F-B5).
import { useOrder } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { Screen } from "../components/Screen";
import { Load, RowsSkeleton } from "../components/States";
import { Totals } from "../components/Totals";
import { replace } from "../lib/nav";
import { useT } from "../texts";
import { justOrdered } from "./Checkout";

export function OrderOk({ id }: { id: string }) {
  const t = useT();
  const made = justOrdered.use();
  const order = useOrder(id);
  const data = order.data ?? (made?.id === id ? made : undefined);
  return (
    <Screen>
      <Load query={{ ...order, data }} skeleton={<RowsSkeleton />}>
        {(o) => (
          <div className="flex flex-col items-center gap-4 pt-6 text-center">
            <svg width="120" height="120" viewBox="0 0 120 120" fill="none" className="text-accent" aria-hidden="true">
              <circle cx="60" cy="60" r="46" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="ok-ring" transform="rotate(-90 60 60)" />
              <path d="M42 61l12 12 24-26" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="ok-tick" />
              {[0, 60, 120, 180, 240, 300].map((turn) => (
                <circle key={turn} cx="60" cy="20" r="4" fill="currentColor" className="ok-drop" style={{ ["--turn" as string]: `${turn}deg` }} />
              ))}
            </svg>
            <h1 className="t-display">{t("ok.title", { order_no: t("order.no", { no: o.no }) })}</h1>
            <p className="t-body text-text-2">{t(o.paymentMethod === "cod" ? "ok.cod" : "ok.online")}</p>
            <section className="w-full rounded-lg bg-surface p-4 text-left">
              <Totals totals={o} ordered />
            </section>
          </div>
        )}
      </Load>
      <BottomBar main={{ text: t("ok.details"), onClick: () => replace(`/orders/${id}`) }} second={{ text: t("ok.continue"), onClick: () => replace("/") }} />
    </Screen>
  );
}
