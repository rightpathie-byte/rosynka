// On the cart: where its goods went when «Оплатити» was pressed but nothing has been paid yet.
import { useEffect, useRef, useState } from "react";
import type { CartDto, OrderDetailsDto, OrderDto } from "../../../shared/types";
import { request } from "../api/client";
import { putCart } from "../api/cart";
import { orderChanged, putOrder, useOrders } from "../api/queries";
import { showError } from "../lib/errors";
import { clock, local, price } from "../lib/format";
import { go } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";
import { ItemPhoto } from "../screens/Orders";
import { Button } from "./Button";
import { StatusPill } from "./StatusPill";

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
  const until = order.holdUntil ?? 0;
  const left = until - now;
  const toCart = async () => {
    setBusy(true);
    try {
      const r = await request<{ order: OrderDetailsDto; cart: CartDto }>("POST", `/orders/${encodeURIComponent(order.id)}/to-cart`);
      putCart(r.cart);
      putOrder(r.order);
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
      <header className="flex items-center justify-between gap-3">
        <h2 className="t-h3">{t("order.no", { no: order.no })}</h2>
        <StatusPill status={order.status} />
      </header>
      <ul className="mt-4 flex flex-col gap-3">
        {order.items.map((i) => (
          <li key={i.variantId} className="flex items-center gap-3">
            <ItemPhoto productId={i.productId} image={i.image} size="size-14" />
            <span className="min-w-0 flex-1">
              <span className="t-small line-clamp-2">{local(i, "name", t.lang)}</span>
              <span className="t-caption text-text-2">
                {local(i, "label", t.lang)} × {i.qty}
              </span>
            </span>
            <span className="t-strong shrink-0 tabular-nums">{price(i.price * i.qty, t.lang)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full origin-left rounded-full bg-accent transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / (until - order.createdAt)))})` }} />
      </div>
      <p className="t-small mt-2 text-text-2 tabular-nums">{t("cart.unpaid.hold", { time: clock(left) })}</p>
      <div className="mt-4 flex flex-col gap-1">
        <Button block disabled={busy} onClick={() => go(`/pay/${order.id}`)}>
          {t("order.pay", { total: price(order.total, t.lang) })}
        </Button>
        <button type="button" disabled={busy} onClick={() => void toCart()} className="t-strong -mb-2 py-3 text-accent disabled:opacity-40">
          {t("cart.unpaid.back")}
        </button>
      </div>
    </section>
  );
}
