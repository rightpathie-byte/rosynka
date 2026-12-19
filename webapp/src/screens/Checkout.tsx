// S-CHECKOUT (B-08): contact, delivery, payment on one screen. The form lives outside the screen: «back» to the cart
// and here again loses nothing.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CartDto, CheckoutBody, CheckoutDto, CityDto, OrderDto, PriceChange, QuoteDto, ShopDto, WarehouseDto } from "../../../shared/types";
import type { DeliveryType, PaymentMethod } from "../../../shared/constants";
import { flushCart, putCart } from "../api/cart";
import { ApiFailure, request } from "../api/client";
import { getQuote, KEYS, orderChanged, putOrder, queryClient, useMe, useShop } from "../api/queries";
import { Autocomplete } from "../components/Autocomplete";
import { BottomBar } from "../components/BottomBar";
import { Chip } from "../components/Chip";
import { BOX, Field, TextField } from "../components/Field";
import { Screen } from "../components/Screen";
import { Load, RowsSkeleton } from "../components/States";
import { Totals } from "../components/Totals";
import { ask } from "../lib/dialog";
import { codeOf, showError } from "../lib/errors";
import { day, local, price } from "../lib/format";
import { askMia, back, replace } from "../lib/nav";
import { nativeReveal, typing } from "../lib/keyboard";
import { payAt } from "../lib/pay";
import { normalizePhone, showPhone } from "../lib/phone";
import { promoText } from "../lib/promoText";
import { createStore } from "../lib/store";
import { canRequestContact, confirmClosing, haptic, requestContact } from "../lib/telegram";
import { useT } from "../texts";

interface Place {
  ref?: string;
  name: string;
}
interface Form {
  name: string;
  phone: string;
  delivery: DeliveryType;
  city: Place | null;
  warehouse: Place | null;
  /** Nova Poshta does not answer: the place is typed by hand (E-14). */
  manual: "no" | "down" | "chosen";
  payment: PaymentMethod;
  comment: string | null;
  lastTime: boolean;
}
const formStore = createStore<Form | null>(null);
const set = (patch: Partial<Form>) => formStore.set((f) => f && { ...f, ...patch });

function firstForm(q: QuoteDto, shop: ShopDto): Form {
  const last = q.lastDelivery;
  const pickup = last?.type === "pickup" && shop.settings.pickup !== null;
  const np = last?.type === "nova_poshta" ? last : null;
  return {
    name: q.contact.name,
    phone: showPhone(q.contact.phone),
    delivery: pickup ? "pickup" : "nova_poshta",
    city: np?.city ?? null,
    warehouse: np?.warehouse ?? null,
    manual: np && !np.city.ref ? "chosen" : "no",
    payment: shop.payments.online ? "online" : "cod",
    comment: null,
    lastTime: last !== null,
  };
}

/** Stock, prices or the code have changed since the cart (E-01…E-03). true = agreed, try again. */
async function agree(e: unknown, t: ReturnType<typeof useT>, shop: ShopDto): Promise<boolean> {
  if (!(e instanceof ApiFailure)) throw e;
  const put = async (variantId: string, qty: number) => putCart((await request<{ cart: CartDto }>("PUT", `/cart/items/${encodeURIComponent(variantId)}`, { qty })).cart);
  switch (e.code) {
    case "OUT_OF_STOCK": {
      haptic.warning();
      const items = (e.details.items ?? []) as { variantId: string; nameUk: string; nameEn: string; available: number }[];
      if (items.length === 0) throw e;
      void queryClient.invalidateQueries({ queryKey: KEYS.catalog });
      for (const i of items) {
        const product = local(i, "name", t.lang);
        const n = i.available;
        const a = await ask(
          n === 0
            ? { title: t("dlg.sold_out.title", { product }), lines: [t("dlg.sold_out.text")], ok: t("dlg.sold_out.ok"), other: t("dlg.sold_out.mia") }
            : { title: t("dlg.short.title", { product, n }), lines: [t("dlg.short.text", { n })], ok: t("dlg.short.ok"), other: t("cart.remove") },
        );
        if (a === null) return false;
        if (n === 0 && a === "other") {
          askMia(product);
          return false;
        }
        await put(i.variantId, a === "ok" ? n : 0);
      }
      return true;
    }
    case "PRICE_CHANGED": {
      haptic.warning();
      const items = (e.details.items ?? []) as PriceChange[];
      const lines = items.map((i) => t("dlg.price.item", { product: local(i, "name", t.lang), old: price(i.old, t.lang), new: price(i.new, t.lang) }));
      const a = await ask({ title: t("dlg.price.title"), lines: [...lines, t("dlg.new_total", { total: price(Number(e.details.total), t.lang) })], ok: t("dlg.price.ok"), other: t("dlg.price.back") });
      if (a === "other") back();
      return a === "ok";
    }
    case "PROMO_INVALID": {
      haptic.warning();
      const why = promoText(e.details as never, shop.categories, t);
      const a = await ask({ title: t("dlg.promo.title", { code: String(e.details.code) }), lines: [why, t("dlg.new_total", { total: price(Number(e.details.total), t.lang) })], ok: t("dlg.promo.ok"), other: t("dlg.promo.back") });
      if (a === "ok") putCart((await request<{ cart: CartDto }>("DELETE", "/cart/promo")).cart);
      return a === "ok";
    }
    default:
      throw e;
  }
}

export function Checkout() {
  const t = useT();
  const shop = useShop();
  const form = formStore.use();
  const delivery = form?.delivery ?? "nova_poshta";
  // Always asked again: these are the sums the buyer agrees to.
  const quote = useQuery({
    queryKey: ["quote", delivery],
    queryFn: async () => {
      await flushCart();
      return getQuote(delivery);
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    placeholderData: (before) => before,
  });
  const { data: q, error } = quote;
  useEffect(() => {
    if (q && shop.data && !formStore.get()) formStore.set(firstForm(q, shop.data));
  }, [q, shop.data]);

  // The cart needs a decision before there is anything to agree to.
  const asking = useRef(false);
  useEffect(() => {
    if (!error || !shop.data || asking.current) return;
    if (codeOf(error) === "VALIDATION") return replace("/cart");
    if (!["OUT_OF_STOCK", "PROMO_INVALID"].includes(codeOf(error))) return;
    asking.current = true;
    agree(error, t, shop.data)
      .then((ok) => (ok ? void quote.refetch() : location.hash.startsWith("#/checkout") && back()))
      .catch(showError)
      .finally(() => (asking.current = false));
  }, [error, shop.data]);

  const decision = error && ["OUT_OF_STOCK", "PROMO_INVALID", "VALIDATION"].includes(codeOf(error));
  const ready = q && shop.data && form ? { q, shop: shop.data, form } : undefined;
  return (
    <Screen title={t("co.title")}>
      <Load
        query={{ data: ready, error: error ?? shop.error, isError: (quote.isError && !decision) || shop.isError, refetch: () => (shop.isError ? shop.refetch() : quote.refetch()) }}
        skeleton={<RowsSkeleton className="h-40" />}
      >
        {(d) => <FormView {...d} stale={quote.isPlaceholderData || quote.isFetching} refresh={() => quote.refetch()} />}
      </Load>
    </Screen>
  );
}

function FormView({ q, shop, form: f, stale, refresh }: { q: QuoteDto; shop: ShopDto; form: Form; stale: boolean; refresh: () => Promise<unknown> }) {
  const t = useT();
  const { data: me } = useMe();
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const branch = useRef<HTMLInputElement>(null);
  const { pickup } = shop.settings;
  useEffect(() => {
    confirmClosing(true);
    return () => confirmClosing(false);
  }, []);

  const np = f.delivery === "nova_poshta";
  const phone = normalizePhone(f.phone);
  const errors = {
    name: f.name.trim().length < 2 ? t("co.err.name") : null,
    phone: phone ? null : t("co.err.phone"),
    city: np && (f.city?.name.trim().length ?? 0) < 2 ? t("co.err.city") : null,
    warehouse: np && !f.warehouse?.name.trim() ? t("co.err.warehouse") : null,
  };
  const shown = (key: keyof typeof errors) => (tried ? errors[key] : null);

  const send = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) {
      haptic.error();
      requestAnimationFrame(() => {
        const first = root.current?.querySelector("[data-invalid]");
        first?.querySelector("input")?.focus({ preventScroll: !nativeReveal });
        // On a phone the focus itself brings the field into view (lib/keyboard).
        if (!typing.get()) first?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    setSending(true);
    let { hash, cart } = q;
    try {
      // Each refusal the buyer agrees to means one more try with fresh sums.
      for (;;) {
        try {
          const body: CheckoutBody = {
            contact: { name: f.name.trim(), phone: phone! },
            delivery: np ? { type: "nova_poshta", city: f.city!, warehouse: f.warehouse! } : { type: "pickup" },
            payment: f.payment,
            comment: f.comment?.trim() || null,
            quoteHash: hash,
            seen: cart.items.map(({ variantId, price: p }) => ({ variantId, price: p })),
          };
          const { order, payUrl } = await request<CheckoutDto>("POST", "/checkout", body);
          formStore.set(null);
          // Known at once: the cart and the list of orders do not wait for the server.
          queryClient.setQueryData<CartDto>(KEYS.cart, { ...cart, items: [], count: 0, promo: null });
          putOrder(order);
          orderChanged();
          if (order.status === "pending_payment") {
            replace(`/pay/${order.id}`);
            if (payUrl) void payAt(payUrl, me?.mode === "demo", t);
            return;
          }
          haptic.success();
          justOrdered.set(order);
          replace(`/order-ok/${order.id}`);
          return;
        } catch (e) {
          if (!(await agree(e, t, shop))) return;
          try {
            ({ hash, cart } = await getQuote(f.delivery));
          } catch (e2) {
            if (codeOf(e2) === "VALIDATION") return replace("/cart"); // nothing left in it
            if (!(await agree(e2, t, shop))) return;
            ({ hash, cart } = await getQuote(f.delivery));
          }
        }
      }
    } catch (e) {
      showError(e);
    } finally {
      setSending(false);
      if (location.hash.startsWith("#/checkout")) void refresh();
    }
  };

  const npDown = () => f.manual === "no" && set({ manual: "down", city: f.city && { name: f.city.name }, warehouse: f.warehouse && { name: f.warehouse.name } });
  const total = price(q.cart.totals.total, t.lang);
  return (
    <div ref={root} className="flex flex-col gap-4">
      <Card title={t("co.contact")}>
        <TextField label={t("co.name")} required value={f.name} error={shown("name")} autoComplete="name" maxLength={80} onChange={(name) => set({ name })} />
        <TextField
          label={t("co.phone")}
          required
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={24}
          placeholder="+380"
          value={f.phone}
          error={shown("phone")}
          hint={t("co.phone.why")}
          onChange={(v) => set({ phone: v })}
          onBlur={() => set({ phone: showPhone(f.phone) })}
        />
        {canRequestContact && !phone && (
          <button type="button" className="t-strong -my-1 self-start py-2 text-accent" onClick={() => void requestContact().then((p) => p && set({ phone: showPhone(p) }))}>
            {t("co.phone.take")}
          </button>
        )}
      </Card>

      <Card title={t("co.delivery")} note={f.lastTime ? t("co.last_time") : undefined}>
        {pickup && (
          <div className="flex gap-2">
            <Chip surface="bg-surface-2" on={np} onClick={() => set({ delivery: "nova_poshta", lastTime: false })}>
              {t("co.np")}
            </Chip>
            <Chip surface="bg-surface-2" on={!np} onClick={() => set({ delivery: "pickup", lastTime: false })}>
              {t("co.pickup")}
            </Chip>
          </div>
        )}
        {np && f.manual !== "no" && (
          <>
            {f.manual === "down" && (
              <p role="status" className="t-small text-warning">
                {t("co.np_down")}
              </p>
            )}
            <TextField label={t("co.city")} required value={f.city?.name ?? ""} error={shown("city") && t("co.city")} maxLength={120} onChange={(name) => set({ city: { name }, lastTime: false })} />
            <TextField label={t("co.warehouse")} required value={f.warehouse?.name ?? ""} error={shown("warehouse") && t("co.warehouse")} maxLength={200} onChange={(name) => set({ warehouse: { name }, lastTime: false })} />
          </>
        )}
        {np && f.manual === "no" && (
          <>
            <Autocomplete<CityDto>
              label={t("co.city")}
              value={f.city?.name ?? ""}
              error={shown("city")}
              min={2}
              queryKey={["np-city"]}
              search={async (s) => (await request<{ cities: CityDto[] }>("GET", `/delivery/cities?q=${encodeURIComponent(s)}`)).cities}
              onFail={npDown}
              onPick={(c) => set({ city: c, warehouse: null, lastTime: false })}
              id={(c) => c.ref}
              next={branch}
            >
              {(c) => <span className="t-body">{c.name}</span>}
            </Autocomplete>
            <Autocomplete<WarehouseDto>
              key={f.city?.ref}
              inputRef={branch}
              label={t("co.warehouse")}
              value={f.warehouse?.name ?? ""}
              error={shown("warehouse")}
              disabled={!f.city?.ref}
              min={0}
              queryKey={["np-warehouse", f.city?.ref]}
              search={async (s) => (await request<{ warehouses: WarehouseDto[] }>("GET", `/delivery/warehouses?city=${encodeURIComponent(f.city?.ref ?? "")}&q=${encodeURIComponent(s)}`)).warehouses}
              onFail={npDown}
              onPick={(w) => set({ warehouse: w && { ref: w.ref, name: [w.name, w.address].filter(Boolean).join(": ").slice(0, 200) }, lastTime: false })}
              id={(w) => w.ref}
            >
              {(w) => (
                <>
                  <span className="t-body">{w.name}</span>
                  <span className="t-small text-text-2">{[w.address, w.type === "locker" && t("co.locker"), w.maxWeight && t("co.weight", { n: w.maxWeight })].filter(Boolean).join(" · ")}</span>
                </>
              )}
            </Autocomplete>
          </>
        )}
        {np && q.eta && <p className="t-small text-text-2">{t("co.eta", { date_from: day(q.eta.from, t.lang), date_to: day(q.eta.to, t.lang) })}</p>}
        {!np && pickup && <p className="t-body">{t("co.pickup.text", { pickup_address: local(pickup, "address", t.lang), pickup_hours: `${pickup.hours.from}–${pickup.hours.to}` })}</p>}
      </Card>

      <Card title={t("co.payment")}>
        <div role="radiogroup" aria-label={t("co.payment")} className="flex flex-col gap-1">
          {shop.payments.online && (
            <Option on={f.payment === "online"} onClick={() => set({ payment: "online" })} hint={t("co.online.hint")}>
              {t("co.online")}
            </Option>
          )}
          {shop.payments.cod && (
            <Option on={f.payment === "cod"} onClick={() => set({ payment: "cod" })} hint={np ? t("co.cod.fee") : undefined}>
              {t("co.cod")}
            </Option>
          )}
        </div>
      </Card>

      {f.comment === null ? (
        <button type="button" className="t-strong -my-1 self-start py-2 text-accent" onClick={() => set({ comment: "" })}>
          {t("co.comment.add")}
        </button>
      ) : (
        <Field label={t("co.comment")}>{(a) => <textarea {...a} rows={3} maxLength={500} className={`${BOX} border-border bg-surface py-3`} value={f.comment ?? ""} onChange={(e) => set({ comment: e.target.value })} />}</Field>
      )}

      {me?.mode === "demo" && <p className="t-caption rounded-lg bg-accent-soft px-4 py-2.5 text-on-accent-soft">{t("co.demo")}</p>}
      <section className="rounded-lg bg-surface p-4">
        <h2 className="t-strong mb-3">
          {t.plural("co.sum", q.cart.count)} · {total}
        </h2>
        <Totals totals={q.cart.totals} busy={stale && !sending} />
      </section>
      <p className="t-caption text-center text-text-2">{t("co.terms")}</p>
      <BottomBar inPage main={{ text: f.payment === "online" ? t("co.pay", { total }) : t("co.place"), progress: sending, disabled: stale && !sending, onClick: () => void send() }} />
    </div>
  );
}

/** The order that has just been made: its screen opens without asking the server again. */
export const justOrdered = createStore<OrderDto | null>(null);

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="t-h3">{title}</h2>
        {note && <span className="t-caption text-text-2">{note}</span>}
      </header>
      {children}
    </section>
  );
}

function Option({ on, onClick, hint, children }: { on: boolean; onClick: () => void; hint?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className="flex min-h-12 items-center gap-3 text-left"
    >
      <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-accent" : "border-border"}`}>{on && <span className="size-2.5 rounded-full bg-accent" />}</span>
      <span>
        <span className="t-body block">{children}</span>
        {hint && <span className="t-small block text-text-2">{hint}</span>}
      </span>
    </button>
  );
}
