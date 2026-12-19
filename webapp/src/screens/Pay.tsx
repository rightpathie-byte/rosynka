// S-PAY-WAIT and S-PAY-FAIL (F-B5, E-04…E-06): the server tells when the bank has answered.
import { CircleAlert, Droplet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { OrderDetailsDto, PaymentStateDto } from "../../../shared/types";
import { request } from "../api/client";
import { orderChanged, useMe, useOrder, usePayment } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { Screen } from "../components/Screen";
import { Load, RowsSkeleton } from "../components/States";
import { ask } from "../lib/dialog";
import { showError } from "../lib/errors";
import { clock } from "../lib/format";
import { replace } from "../lib/nav";
import { payAt } from "../lib/pay";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";

export function Pay({ id }: { id: string }) {
  const payment = usePayment(id);
  const status = payment.data?.status;
  useEffect(() => {
    if (!status || status === "pending_payment") return;
    orderChanged();
    if (status === "expired") return;
    const paid = status !== "cancelled";
    if (paid) haptic.success();
    replace(paid ? `/order-ok/${id}` : `/orders/${id}`);
  }, [status, id]);
  return (
    <Screen>
      <Load query={payment} skeleton={<RowsSkeleton n={1} className="h-60" />}>
        {(p) => (p.status === "expired" ? <Expired /> : <Waiting id={id} state={p} at={payment.dataUpdatedAt} />)}
      </Load>
    </Screen>
  );
}

/** What is left of the hold, every second. */
function useLeft(state: PaymentStateDto, at: number): string {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return clock(state.holdLeftMs - Math.max(0, now - at));
}

function Waiting({ id, state, at }: { id: string; state: PaymentStateDto; at: number }) {
  const t = useT();
  const time = useLeft(state, at);
  const { data: me } = useMe();
  const { data: order } = useOrder(id);
  const [busy, setBusy] = useState(false);
  // After «try again» the old refusal is no news: we wait for the next answer.
  const [seen, setSeen] = useState<number | null>(null);
  const failed = state.failure !== null && state.failedAt !== seen;
  useEffect(() => {
    if (failed) haptic.error();
  }, [failed]);

  const open = async () => {
    setBusy(true);
    try {
      const url = state.pageUrl ?? (await request<{ payUrl: string }>("POST", `/orders/${encodeURIComponent(id)}/pay`)).payUrl;
      setSeen(state.failedAt);
      void payAt(url, me?.mode === "demo", t);
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  const onDelivery = async () => {
    const order_no = order ? t("order.no", { no: order.no }) : "";
    if (!failed && (await ask({ title: t("pay.change.title"), lines: [t("pay.change.text", { order_no })], ok: t("pay.cod"), other: t("dlg.promo.back") })) !== "ok") return;
    setBusy(true);
    try {
      await request<{ order: OrderDetailsDto }>("POST", `/orders/${encodeURIComponent(id)}/cod`);
      orderChanged();
      haptic.success();
      replace(`/order-ok/${id}`);
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };

  const cod = (text: string) => (state.canPayOnDelivery ? { text, disabled: busy, onClick: () => void onDelivery() } : undefined);
  return failed ? (
    <>
      <Middle icon={<CircleAlert size={56} strokeWidth={1.25} className="text-danger" />} title={t("pay.fail.title")}>
        <p className="t-body text-text-2">{t(`pay.fail.${state.failure!}`)}</p>
        <p className="t-small text-text-2 tabular-nums">{t("pay.fail.hold", { time })}</p>
      </Middle>
      <BottomBar main={{ text: t("err.retry"), progress: busy, onClick: () => void open() }} second={cod(t("pay.cod"))} />
    </>
  ) : (
    <>
      <Middle icon={<Droplet size={56} strokeWidth={1.25} className="pay-drop text-accent" />} title={t("pay.wait.title")}>
        <p className="t-body text-text-2">{t("pay.wait.text")}</p>
        <p className="t-small text-text-2 tabular-nums">{t("pay.hold", { time })}</p>
      </Middle>
      <BottomBar main={{ text: t("pay.reopen"), progress: busy, onClick: () => void open() }} second={cod(t("pay.change"))} />
    </>
  );
}

function Expired() {
  const t = useT();
  return (
    <>
      <Middle icon={<CircleAlert size={56} strokeWidth={1.25} className="text-warning" />} title={t("pay.expired.title")}>
        <p className="t-body text-text-2">{t("pay.expired.text")}</p>
      </Middle>
      <BottomBar main={{ text: t("pay.expired.button"), onClick: () => replace("/cart") }} />
    </>
  );
}

function Middle({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 pt-[16vh] text-center">
      <span aria-hidden="true">{icon}</span>
      <h1 className="t-h3 mt-3">{title}</h1>
      {children}
    </div>
  );
}
