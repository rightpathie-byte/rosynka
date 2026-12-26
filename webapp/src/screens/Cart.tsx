// S-CART (B-07).
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useState } from "react";
import type { CartDto, CartLineDto, CategoryDto, PromoProblem } from "../../../shared/types";
import { cartBusy, flushCart, putCart, setQty, useCart } from "../api/cart";
import { ApiFailure, request } from "../api/client";
import { useOrders, useShop } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { Button } from "../components/Button";
import { BOX } from "../components/Field";
import { Photo } from "../components/Photo";
import { Screen } from "../components/Screen";
import { Bone, Empty, Load, RowsSkeleton } from "../components/States";
import { Stepper } from "../components/Stepper";
import { Totals } from "../components/Totals";
import { UnpaidOrder } from "../components/UnpaidOrder";
import { errorText, showError } from "../lib/errors";
import { local, price } from "../lib/format";
import { calm } from "../lib/motion";
import { go, replace } from "../lib/nav";
import { promoText } from "../lib/promoText";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT } from "../texts";

export function Cart() {
  const t = useT();
  const cart = useCart();
  const { data: shop } = useShop();
  const orders = useOrders();
  const unpaid = orders.data?.some((o) => o.status === "pending_payment");
  const n = cart.data?.count ?? 0;
  return (
    <Screen tab title={n > 0 ? t("cart.title.n", { n }) : t("cart.title")}>
      <UnpaidOrder />
      <Load
        query={cart}
        skeleton={
          <div className="flex flex-col gap-3">
            <RowsSkeleton />
            <Bone className="h-36 rounded-lg" />
          </div>
        }
      >
        {(c) =>
          c.items.length === 0 ? (
            // «Empty» next to the goods waiting for payment would be a lie.
            unpaid ? null : orders.isPending ? (
              <RowsSkeleton />
            ) : (
            <Empty title={t("cart.empty")} text={t("cart.empty.hint")}>
              <Button small onClick={() => replace("/")}>
                {t("cart.to_hits")}
              </Button>
              <Button small look="soft" onClick={() => replace("/mia")}>
                {t("mia.ask")}
              </Button>
            </Empty>
            )
          ) : (
            <Filled cart={c} categories={shop?.categories ?? []} freeFrom={shop?.settings.freeDeliveryFrom ?? null} />
          )
        }
      </Load>
    </Screen>
  );
}

function Filled({ cart, categories, freeFrom }: { cart: CartDto; categories: CategoryDto[]; freeFrom: number | null }) {
  const t = useT();
  const busy = cartBusy.use();
  const [going, setGoing] = useState(false);
  const { toFreeDelivery: left } = cart.totals;
  const remove = (line: CartLineDto) => {
    setQty(line, 0);
    // What is not sold any more cannot come back.
    const undo = line.state === "ok" ? { label: t("cart.undo"), run: () => setQty(line, line.qty) } : undefined;
    toast(t("cart.removed"), "info", undo);
  };
  const checkout = async () => {
    setGoing(true);
    const sent = await flushCart();
    setGoing(false);
    if (sent) go("/checkout");
    else toast(t("err.offline"), "error");
  };
  return (
    <>
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col">
          <AnimatePresence initial={false}>
            {cart.items.map((i) => (
              <m.li key={i.variantId} exit={calm() ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={{ duration: calm() ? 0 : 0.2 }} className="overflow-hidden">
                <Line line={i} categories={categories} onRemove={() => remove(i)} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
        {left !== null && freeFrom !== null && cart.count > 0 && (
          <div>
            <p className="t-small mb-1.5 text-text-2">{t("cart.to_free", { amount: price(left, t.lang) })}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full origin-left rounded-full bg-accent transition-transform duration-300" style={{ transform: `scaleX(${Math.max(0, Math.min(1, 1 - left / freeFrom))})` }} />
            </div>
          </div>
        )}
        <Promo cart={cart} categories={categories} />
        <section className="rounded-lg bg-surface p-4">
          <Totals totals={cart.totals} busy={busy} />
        </section>
      </div>
      {/* Not Telegram's button: hidden for the keyboard, it leaves an empty strip on iPhone. */}
      <BottomBar inPage aboveTabs main={{ text: t("cart.checkout", { total: price(cart.totals.total, t.lang) }), disabled: cart.count === 0, progress: going, onClick: () => void checkout() }} />
    </>
  );
}

function Line({ line: i, categories, onRemove }: { line: CartLineDto; categories: CategoryDto[]; onRemove: () => void }) {
  const t = useT();
  const name = local(i, "name", t.lang);
  const gone = i.state === "gone";
  const note = gone ? t("cart.gone") : i.state === "sold_out" ? t("product.sold_out") : i.state === "short" ? t("cart.short", { n: i.available }) : null;
  return (
    <div className="mb-3 flex gap-3 rounded-lg bg-surface p-2.5">
      <Photo src={i.image} width={160} category={categories.find((c) => c.id === i.categoryId)} faded={gone || i.state === "sold_out"} iconSize={26} className="size-[72px] shrink-0 rounded-sm" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {gone ? (
          <p className="t-small line-clamp-2 text-text-2">{name}</p>
        ) : (
          <button type="button" className="t-small -my-2 py-2 text-left" onClick={() => go(`/product/${i.productId}`)}>
            <span className="line-clamp-2">{name}</span>
          </button>
        )}
        <p className="t-caption text-text-2">{local(i, "label", t.lang)}</p>
        {note && <p className={`t-caption ${i.state === "short" ? "text-warning" : "text-danger"}`}>{note}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          {gone || i.state === "sold_out" ? (
            <button type="button" className="t-strong -my-1 py-2 text-accent" onClick={onRemove}>
              {t("cart.remove")}
            </button>
          ) : (
            <Stepper bin qty={i.qty} max={i.available} name={name} onChange={(n) => (n === 0 ? onRemove() : setQty(i, n))} />
          )}
          {!gone && (
            <span key={i.qty} className="t-strong roll tabular-nums">
              {price(i.price * i.qty, t.lang)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Promo({ cart, categories }: { cart: CartDto; categories: CategoryDto[] }) {
  const t = useT();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const now = cart.promo;
  const error = refused ?? (now?.problem ? promoText(now.problem, categories, t) : null);

  const apply = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setRefused(null);
    try {
      await flushCart();
      const r = await request<{ cart: CartDto; replaced: string | null }>("PUT", "/cart/promo", { code });
      putCart(r.cart);
      setCode("");
      haptic.success();
      const ok = r.cart.promo?.code ?? code;
      toast(r.replaced ? t("cart.promo.replaced", { code: ok }) : t("cart.promo.ok", { code: ok, discount: price(r.cart.totals.discount, t.lang) }), "success");
    } catch (e) {
      haptic.error();
      setRefused(e instanceof ApiFailure && e.code === "PROMO_INVALID" ? promoText(e.details as unknown as PromoProblem, categories, t) : errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const drop = async () => {
    setRefused(null);
    try {
      putCart((await request<{ cart: CartDto }>("DELETE", "/cart/promo")).cart);
    } catch (e) {
      showError(e);
    }
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        void apply();
      }}
    >
      {now && (
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className={`t-strong ${now.problem ? "text-text-2 line-through" : "text-success"}`}>{now.problem ? now.code : t("cart.promo.ok", { code: now.code, discount: price(cart.totals.discount, t.lang) })}</span>
          <button type="button" className="t-small py-2 text-accent" onClick={() => void drop()}>
            {t("cart.remove")}
          </button>
        </div>
      )}
      <div className="flex gap-2">
        <input
          aria-label={t("cart.promo")}
          aria-invalid={!!error}
          placeholder={t("cart.promo")}
          value={code}
          maxLength={32}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          enterKeyHint="done"
          onChange={(e) => {
            setCode(e.target.value);
            setRefused(null);
          }}
          className={`${BOX} h-12 min-w-0 flex-1 bg-surface ${error ? "border-danger" : "border-border"}`}
        />
        <Button type="submit" look="soft" loading={busy} disabled={!code.trim()}>
          {t("cart.promo.apply")}
        </Button>
      </div>
      {error && (
        <p role="alert" className="t-small mt-1.5 text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
