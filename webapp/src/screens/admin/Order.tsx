// S-ADM-ORDER, D-SHIP and D-ADM-CANCEL (F-A2). The last two are screens, not sheets: a field in a sheet would share the
// little room above the keyboard with the sheet's own buttons.
import { Copy, MessageCircle, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CANCEL_REASONS, TTN, type CancelReason } from "../../../../shared/constants";
import type { AdminOrderDto } from "../../../../shared/types";
import { useAdminOrder, useMoveOrder } from "../../api/admin";
import { useShop } from "../../api/queries";
import { BottomBar } from "../../components/BottomBar";
import { Button } from "../../components/Button";
import { BOX, TextField } from "../../components/Field";
import { Screen } from "../../components/Screen";
import { Load, RowsSkeleton } from "../../components/States";
import { StatusPill } from "../../components/StatusPill";
import { Totals } from "../../components/Totals";
import { showError } from "../../lib/errors";
import { dateTime, local, price } from "../../lib/format";
import { callTarget } from "../../lib/launch";
import { back, go } from "../../lib/nav";
import { showPhone } from "../../lib/phone";
import { haptic, openTelegramLink, tg } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT, type T } from "../../texts";
import { ItemPhoto } from "../Orders";

async function copy(text: string, t: T): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast(t("order.copied"), "success");
  } catch (e) {
    showError(e);
  }
}

function reasonText(reason: string, t: T): string {
  const known = CANCEL_REASONS.find((r) => r === reason);
  return known ? t(`adm.reason.${known}`) : reason.replace(/^other:\s*/, "");
}

export function AdminOrder({ id }: { id: string }) {
  const t = useT();
  const order = useAdminOrder(id);
  return (
    <Screen title={order.data ? t("order.title", { no: order.data.no }) : undefined}>
      <Load query={order} skeleton={<RowsSkeleton className="h-32" />}>
        {(o) => <Details order={o} />}
      </Load>
    </Screen>
  );
}

const ACTION = "t-strong flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-accent-soft px-3 text-on-accent-soft";

function Details({ order: o }: { order: AdminOrderDto }) {
  const t = useT();
  const { data: shop } = useShop();
  const move = useMoveOrder(o);
  const pickup = shop?.settings.pickup;
  const byPost = o.delivery.type === "nova_poshta";
  const progress = move.isPending;
  const main =
    o.status === "new"
      ? { text: t("adm.do.confirm"), progress, onClick: () => move.mutate({ to: "confirmed" }) }
      : o.status === "confirmed"
        ? { text: t(byPost ? "adm.do.ship" : "adm.do.ready"), progress, onClick: () => (byPost ? go(`/admin/orders/${o.id}/ship`) : move.mutate({ to: "shipped" })) }
        : o.status === "shipped"
          ? { text: t("adm.do.complete"), progress, onClick: () => move.mutate({ to: "completed" }) }
          : undefined;
  const canCancel = o.status === "new" || o.status === "confirmed" || o.status === "pending_payment";
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg bg-surface p-4">
        <StatusPill status={move.isPending ? move.variables.to : o.status} />
        {o.cancelReason && <p className="t-body mt-3">{t("adm.order.reason", { reason: reasonText(o.cancelReason, t) })}</p>}
        {o.refund && <p className={`t-small mt-1 ${o.refund === "failed" ? "text-danger" : "text-text-2"}`}>{t(`adm.refund.${o.refund}`)}</p>}
        {o.ttn && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
            <span className="t-body tabular-nums">{t("order.ttn", { ttn: o.ttn })}</span>
            <CopyButton text={o.ttn} />
          </div>
        )}
      </section>

      <section className="rounded-lg bg-surface p-4">
        <p className="t-strong">{o.contactName}</p>
        {/* A made-up buyer of the demo has no phone. */}
        {o.phone && (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="t-body tabular-nums">{showPhone(o.phone)}</span>
              <CopyButton text={o.phone} />
            </div>
            <div className="mt-3 flex gap-2">
              {/* Without a username Telegram finds the person by the phone, if they let it. */}
              <button type="button" className={ACTION} onClick={() => openTelegramLink(`https://t.me/${o.username ?? o.phone}`)}>
                <MessageCircle size={18} strokeWidth={1.75} aria-hidden="true" />
                {t("adm.order.write")}
              </button>
              <a className={ACTION} href={`tel:${o.phone}`} target={callTarget(tg?.platform)} rel="noopener">
                <Phone size={18} strokeWidth={1.75} aria-hidden="true" />
                {t("adm.order.call")}
              </a>
            </div>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-4">
        {o.items.map((i) => (
          <div key={i.variantId} className="flex gap-3">
            <ItemPhoto image={i.image} productId={i.productId} />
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
            {o.delivery.type === "nova_poshta" ? `${t("co.np")}: ${o.delivery.city.name}, ${o.delivery.warehouse.name}` : `${t("co.pickup")}${pickup ? `: ${local(pickup, "address", t.lang)}` : ""}`}
          </Fact>
          <Fact name={t("co.payment")}>
            {t(o.paymentMethod === "cod" ? "order.pay_cod" : "order.pay_online")}
            {o.paymentMethod === "online" && ` · ${t(o.paid ? "step.paid" : "adm.order.unpaid")}`}
          </Fact>
          {o.promoCode && <Fact name={t("cart.promo")}>{o.promoCode}</Fact>}
          {o.comment && <Fact name={t("co.comment")}>{o.comment}</Fact>}
        </dl>
      </section>

      <section className="rounded-lg bg-surface p-4">
        <h2 className="t-h3 mb-3">{t("adm.order.history")}</h2>
        <ol className="flex flex-col gap-2.5">
          {o.events.map((e) => (
            <li key={`${e.status}${e.at}`} className="flex items-baseline justify-between gap-3">
              <span className="t-body">
                {t(`status.${e.status}`)}
                {e.by && <span className="text-text-2"> · {e.by}</span>}
              </span>
              <span className="t-small shrink-0 text-text-2">{dateTime(e.at, t.lang)}</span>
            </li>
          ))}
        </ol>
      </section>
      <BottomBar main={main} second={canCancel ? { text: t("order.cancel.short"), disabled: progress, onClick: () => go(`/admin/orders/${o.id}/cancel`) } : undefined} />
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const t = useT();
  return (
    <button type="button" className="t-strong -my-1 flex items-center gap-1.5 py-2 text-accent" onClick={() => void copy(text, t)}>
      <Copy size={18} strokeWidth={1.75} aria-hidden="true" />
      {t("order.copy")}
    </button>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="t-small text-text-2">{name}</dt>
      <dd className="t-body m-0">{children}</dd>
    </div>
  );
}

/** D-SHIP. */
export function AdminShip({ id }: { id: string }) {
  const t = useT();
  const order = useAdminOrder(id);
  return (
    <Screen title={t("adm.do.ship")}>
      <Load query={order} skeleton={<RowsSkeleton n={1} />}>
        {(o) => <ShipForm order={o} />}
      </Load>
    </Screen>
  );
}

function ShipForm({ order }: { order: AdminOrderDto }) {
  const t = useT();
  const [ttn, setTtn] = useState("");
  const [tried, setTried] = useState(false);
  const move = useMoveOrder(order, back);
  const digits = ttn.replace(/\s/g, "");
  const good = TTN.test(digits);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (good) move.mutate({ to: "shipped", ttn: digits });
        else haptic.error();
      }}
    >
      <p className="t-body text-text-2">
        {t("order.no", { no: order.no })} · {order.contactName}
      </p>
      <TextField label={t("adm.ship.ttn")} required inputMode="numeric" autoComplete="off" maxLength={24} value={ttn} onChange={setTtn} error={tried && !good ? t("adm.ship.bad") : null} hint={t("adm.ship.hint", { n: digits.length })} />
      <p className="t-small text-text-2">{t("adm.tell_buyer")}</p>
      <Button type="submit" block loading={move.isPending}>
        {t("adm.do.ship")}
      </Button>
    </form>
  );
}

/** D-ADM-CANCEL. */
export function AdminCancel({ id }: { id: string }) {
  const t = useT();
  const order = useAdminOrder(id);
  return (
    <Screen title={order.data ? t("order.cancel.title", { order_no: t("order.no", { no: order.data.no }) }) : undefined}>
      <Load query={order} skeleton={<RowsSkeleton n={1} className="h-52" />}>
        {(o) => <CancelForm order={o} />}
      </Load>
    </Screen>
  );
}

function CancelForm({ order }: { order: AdminOrderDto }) {
  const t = useT();
  const [choice, setChoice] = useState<CancelReason | "other" | null>(null);
  const [text, setText] = useState("");
  const move = useMoveOrder(order, back);
  const reason = choice === "other" ? (text.trim() ? `other:${text.trim()}` : null) : choice;
  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label={t("adm.cancel.why")} className="overflow-hidden rounded-lg bg-surface">
        {([...CANCEL_REASONS, "other"] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={choice === r}
            className="t-body flex min-h-[52px] w-full items-center gap-3 border-b border-border px-4 text-left last:border-0"
            onClick={() => {
              haptic.select();
              setChoice(r);
            }}
          >
            <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${choice === r ? "border-accent" : "border-border"}`}>{choice === r && <span className="size-2.5 rounded-full bg-accent" />}</span>
            {t(`adm.reason.${r}`)}
          </button>
        ))}
      </div>
      {choice === "other" && <textarea aria-label={t("adm.cancel.other")} placeholder={t("adm.cancel.other")} rows={3} maxLength={200} className={`${BOX} border-border py-3`} value={text} onChange={(e) => setText(e.target.value)} />}
      <p className="t-small text-text-2">
        {t("adm.tell_buyer")}
        {order.paid && ` ${t("adm.cancel.money", { total: price(order.total, t.lang) })}`}
      </p>
      <div className="flex flex-col gap-2">
        <Button block look="danger" disabled={!reason} loading={move.isPending} onClick={() => reason && move.mutate({ to: "cancelled", reason })}>
          {t("order.cancel")}
        </Button>
        <Button block look="plain" onClick={back}>
          {t("dlg.promo.back")}
        </Button>
      </div>
    </div>
  );
}
