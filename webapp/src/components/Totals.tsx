// Sums of a cart or an order: always the server's numbers.
import type { TotalsDto } from "../../../shared/types";
import { price } from "../lib/format";
import { useT } from "../texts";

type Sums = Pick<TotalsDto, "itemsTotal" | "discount" | "deliveryCost" | "total">;

export function Totals({ totals: s, busy = false, ordered = false }: { totals: Sums; busy?: boolean; /** An order that has been made: it may be paid already. */ ordered?: boolean }) {
  const t = useT();
  const row = "flex items-baseline justify-between gap-4";
  return (
    <dl className={`t-body flex flex-col gap-2 tabular-nums transition-opacity ${busy ? "opacity-50" : ""}`} aria-busy={busy}>
      <div className={row}>
        <dt className="text-text-2">{t("cart.items")}</dt>
        <dd className="m-0">{price(s.itemsTotal, t.lang)}</dd>
      </div>
      {s.discount > 0 && (
        <div className={row}>
          <dt className="text-text-2">{t("cart.discount")}</dt>
          <dd className="m-0 text-success">−{price(s.discount, t.lang)}</dd>
        </div>
      )}
      <div className={row}>
        <dt className="text-text-2">{t("cart.delivery")}</dt>
        <dd className="m-0 text-right">{s.deliveryCost === null ? t("cart.delivery.rates") : s.deliveryCost === 0 ? t("cart.delivery.free") : price(s.deliveryCost, t.lang)}</dd>
      </div>
      <div className={`${row} border-t border-border pt-3`}>
        <dt className="t-h3">{t(ordered ? "order.total" : "cart.total")}</dt>
        <dd className="t-price roll m-0" key={s.total}>
          {price(s.total, t.lang)}
        </dd>
      </div>
    </dl>
  );
}
