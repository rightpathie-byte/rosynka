// On the cart: where its goods went when «Оплатити» was pressed but nothing has been paid yet.
import { useEffect, useRef, useState } from "react";
import type { OrderDetailsDto, OrderDto } from "../../../shared/types";
import { request } from "../api/client";
import { orderChanged, useOrders } from "../api/queries";
import { showError } from "../lib/errors";
import { clock, local, price } from "../lib/format";
import { go } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";
import { Button } from "./Button";

export function UnpaidOrder() {
  const { data } = useOrders();
  const order = data?.find((o) => o.status === "pending_payment");
  // Paid or run out while the cart is open: the cart has changed too.
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (last.current && last.current !== order?.id) orderChanged();
    last.current = order?.id;
  }, [order?.id]);
  return order ? <Card key={order.id} order={order} /> : null;
}

function Card({ order }: { order: OrderDto }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const toCart = async () => {
    setBusy(true);
    try {
      const r = await request<{ order: OrderDetailsDto }>("POST", `/orders/${encodeURIComponent(order.id)}/to-cart`);
      orderChanged();
      haptic.success();
      if (r.order.status === "new") go(`/order-ok/${order.id}`); // it was paid this very second
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mb-4 rounded-lg bg-surface p-4">
      <h2 className="t-h3">{t("cart.unpaid", { order_no: t("order.no", { no: order.no }) })}</h2>
      <ul className="t-small mt-2">
        {order.items.map((i) => (
          <li key={i.variantId}>
            {local(i, "name", t.lang)}, {local(i, "label", t.lang)} × {i.qty}
          </li>
        ))}
      </ul>
      <p className="t-small mt-2 text-text-2 tabular-nums">{t("cart.unpaid.hold", { time: clock((order.holdUntil ?? 0) - now) })}</p>
      <div className="mt-3 flex flex-col gap-2">
        <Button block disabled={busy} onClick={() => go(`/pay/${order.id}`)}>
          {t("order.pay", { total: price(order.total, t.lang) })}
        </Button>
        <Button block look="plain" loading={busy} onClick={() => void toCart()}>
          {t("cart.unpaid.back")}
        </Button>
      </div>
    </section>
  );
}
