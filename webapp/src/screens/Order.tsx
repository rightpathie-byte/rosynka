// S-ORDER of the buyer (B-11, B-12).
import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";
import type { OrderDetailsDto, ReorderDto } from "../../../shared/types";
import { putCart } from "../api/cart";
import { request } from "../api/client";
import { KEYS, orderChanged, queryClient, useMe, useOrder, useShop } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { Button } from "../components/Button";
import { Screen } from "../components/Screen";
import { Load, RowsSkeleton } from "../components/States";
import { StatusPill } from "../components/StatusPill";
import { Totals } from "../components/Totals";
import { ask } from "../lib/dialog";
import { showError } from "../lib/errors";
import { dateTime, local, price } from "../lib/format";
import { reorderText, steps } from "../lib/order";
import { askMia, go, replace } from "../lib/nav";
import { payAt } from "../lib/pay";
import { haptic, nativeConfirm, openTelegramLink } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT, type T, type TextKey } from "../texts";
import { showPhone } from "../lib/phone";
import { ItemPhoto } from "./Orders";

export function Order({ id }: { id: string }) {
  const t = useT();
  const order = useOrder(id);
  return (
    <Screen title={order.data ? t("order.title", { no: order.data.no }) : undefined}>
      <Load query={order} skeleton={<RowsSkeleton className="h-32" />}>
        {(o) => <Details order={o} />}
      </Load>
    </Screen>
  );
}

function Details({ order: o }: { order: OrderDetailsDto }) {
  const t = useT();
  const { data: shop } = useShop();
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  const no = t("order.no", { no: o.no });
  const pickup = shop?.settings.pickup;
  const question = () => askMia({ context: { type: "order", id: o.id }, hello: t("mia.hello.order", { order_no: no }) });
  const manager = /^@?(\w{4,32})$/.exec(shop?.settings.contacts.telegram ?? "")?.[1];

  const unpaid = o.status === "pending_payment";
  const pay = async () => {
    setBusy(true);
    try {
      const { payUrl } = await request<{ payUrl: string }>("POST", `/orders/${encodeURIComponent(o.id)}/pay`);
      go(`/pay/${o.id}`);
      void payAt(payUrl, me?.mode === "demo", t);
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    const title = t("order.cancel.title", { order_no: no });
    const money = o.paid ? [t("order.cancel.money")] : [];
    const yes = await (nativeConfirm([title, ...money].join("\n\n"), t("order.cancel.yes"), t("order.cancel.no")) ?? ask({ title, lines: money, ok: t("order.cancel.yes"), other: t("order.cancel.no"), danger: true }).then((a) => a === "ok"));
    if (!yes) return;
    setBusy(true);
    try {
      const r = await request<{ order: OrderDetailsDto }>("POST", `/orders/${encodeURIComponent(o.id)}/cancel`);
      queryClient.setQueryData([...KEYS.orders, o.id], r.order);
      haptic.success();
      toast(t("status.cancelled"), "success");
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
      orderChanged();
    }
  };
  const again = async () => {
    setBusy(true);
    try {
      const r = await request<ReorderDto>("POST", `/cart/reorder/${encodeURIComponent(o.id)}`);
      putCart(r.cart);
      haptic.light();
      const diff = reorderText(r, t);
      toast(diff ?? t("toast.added"), diff ? "info" : "success");
      if (r.added > 0) replace("/cart");
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t("order.copied"), "success");
    } catch (e) {
      showError(e);
    }
  };

  const over = o.status === "completed" || o.status === "cancelled" || o.status === "expired";
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg bg-surface p-4">
        <StatusPill status={o.status} />
        <Timeline order={o} />
        {o.ttn && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="t-body tabular-nums">{t("order.ttn", { ttn: o.ttn })}</span>
            <button type="button" className="t-strong -my-2 flex items-center gap-1.5 py-2 text-accent" onClick={() => void copy(o.ttn!)}>
              <Copy size={18} strokeWidth={1.75} aria-hidden="true" />
              {t("order.copy")}
            </button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-4">
        {o.items.map((i) => (
          <div key={i.variantId} className="flex gap-3">
            <ItemPhoto image={i.image} productId={i.productId} size="size-14" />
            <div className="min-w-0 flex-1">
              <p className="t-small">{local(i, "name", t.lang)}</p>
              <p className="t-caption text-text-2">
                {local(i, "label", t.lang)} × {i.qty}
              </p>
            </div>
            <span className="t-strong tabular-nums">{price(i.price * i.qty, t.lang)}</span>
          </div>
        ))}
        <div className="border-t border-border pt-3">
          <Totals totals={o} ordered />
        </div>
      </section>

      <section className="rounded-lg bg-surface p-4">
        <dl className="flex flex-col gap-3">
          <Fact name={t("co.delivery")}>
            {o.delivery.type === "nova_poshta" ? `${t("co.np")}: ${o.delivery.city.name}, ${o.delivery.warehouse.name}` : `${t("co.pickup")}${pickup ? `: ${local(pickup, "address", t.lang)}, ${pickup.hours.from}–${pickup.hours.to}` : ""}`}
          </Fact>
          <Fact name={t("order.recipient")}>
            {o.contactName}, <span className="whitespace-nowrap">{showPhone(o.phone)}</span>
          </Fact>
          <Fact name={t("co.payment")}>{t(o.paymentMethod === "cod" ? "order.pay_cod" : "order.pay_online")}</Fact>
          {o.comment && <Fact name={t("co.comment")}>{o.comment}</Fact>}
        </dl>
      </section>

      {o.status === "confirmed" && (
        <section className="flex flex-col items-start gap-3 rounded-lg bg-surface p-4">
          <p className="t-small text-text-2">{t("order.locked")}</p>
          <Button small look="plain" onClick={() => (manager ? openTelegramLink(`https://t.me/${manager}`) : question())}>
            {t("order.write")}
          </Button>
        </section>
      )}
      <button type="button" onClick={question} className="t-strong flex items-center gap-2 self-start py-2 text-accent">
        <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
        {t("order.question")}
      </button>
      <BottomBar
        main={unpaid ? { text: t("order.pay", { total: price(o.total, t.lang) }), progress: busy, onClick: () => void pay() } : over ? { text: t("order.again"), progress: busy, onClick: () => void again() } : undefined}
        second={o.status === "new" || unpaid ? { text: t(unpaid ? "order.cancel.short" : "order.cancel"), disabled: busy, onClick: () => void cancel() } : undefined}
      />
    </div>
  );
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="t-small text-text-2">{name}</dt>
      <dd className="t-body m-0">{children}</dd>
    </div>
  );
}

function Timeline({ order }: { order: OrderDetailsDto }) {
  const t = useT();
  const list = steps(order);
  return (
    <ol className="mt-4">
      {list.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
          {i < list.length - 1 && <span className={`absolute top-5 bottom-0 left-[9px] w-0.5 ${list[i + 1]!.at !== null ? "bg-accent" : "bg-border"}`} />}
          <span className={`z-[1] flex size-5 shrink-0 items-center justify-center rounded-full ${s.at !== null ? "bg-accent text-on-accent" : "border-2 border-border bg-surface"}`}>{s.at !== null && <Check size={12} strokeWidth={3} aria-hidden="true" />}</span>
          <span className={`t-body flex flex-1 flex-wrap justify-between gap-x-3 leading-5 ${s.at === null ? "text-text-2" : ""}`}>
            {t(s.key)}
            {s.at !== null && <span className="t-small text-text-2">{dateTime(s.at, t.lang)}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
