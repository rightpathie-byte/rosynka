// S-PRODUCT (B-05): everything on one page, no tabs.
import { Check, CircleAlert, Heart, Sparkles } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { fromMask, SKIN_TYPES } from "../../../shared/constants";
import type { CategoryDto, ProductDto } from "../../../shared/types";
import { salePercent } from "../../../src/shop/pricing";
import { availability, available } from "../../../src/shop/stock";
import { lineOf, setQty, useCart } from "../api/cart";
import { useCatalog, useFavorites, useProduct, useShop, useToggleFavorite } from "../api/queries";
import { BottomBar } from "../components/BottomBar";
import { BottomSheet } from "../components/BottomSheet";
import { Photo } from "../components/Photo";
import { Badges, ProductStrip } from "../components/ProductCard";
import { Screen } from "../components/Screen";
import { Stepper } from "../components/Stepper";
import { Bone, Load } from "../components/States";
import { cardVariant } from "../lib/filters";
import { local, perHundred, price } from "../lib/format";
import { calm, flyToCart } from "../lib/motion";
import { askMia, replace } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT } from "../texts";

export function Product({ id }: { id: string }) {
  const product = useProduct(id);
  return (
    <Screen bleed key={id}>
      <Load
        query={product}
        skeleton={
          <>
            <Bone className="aspect-square max-h-[55vh] w-full" />
            <div className="flex flex-col gap-3 px-5 pt-5">
              <Bone className="h-4 w-1/2 rounded-sm" />
              <Bone className="h-7 w-5/6 rounded-sm" />
              <Bone className="h-7 w-1/3 rounded-sm" />
              <Bone className="h-28 rounded-lg" />
            </div>
          </>
        }
      >
        {(p) => <Details product={p} />}
      </Load>
    </Screen>
  );
}

function Details({ product: p }: { product: ProductDto }) {
  const t = useT();
  const shop = useShop();
  const { data: catalog } = useCatalog();
  const { data: cart } = useCart();
  const categories = catalog?.categories ?? shop.data?.categories ?? [];
  const category = categories.find((c) => c.id === p.categoryId);
  const [chosen, setChosen] = useState(() => cardVariant(p).id);
  const [terms, setTerms] = useState(false);
  const v = p.variants.find((x) => x.id === chosen) ?? p.variants[0]!;
  const gallery = useRef<HTMLDivElement>(null);
  const name = local(p, "name", t.lang);
  const state = availability(v);
  const qty = cart?.items.find((i) => i.variantId === v.id && i.state !== "gone")?.qty ?? 0;
  const soldOut = state.state === "sold_out";
  const per = perHundred(v, t);
  const free = shop.data?.settings.freeDeliveryFrom;
  const skin = fromMask(SKIN_TYPES, p.skinTypes).map((s) => t(`skin.${s}`).toLowerCase());
  const about = [category && local(category, "name", t.lang), skin.length < SKIN_TYPES.length && skin.length > 0 && skin.join(", ")].filter(Boolean).join(" · ");
  const similar = (catalog?.products ?? []).filter((x) => x.id !== p.id && x.categoryId === p.categoryId && x.variants.some((y) => available(y) > 0)).sort((a, b) => b.popularity - a.popularity);
  const cautions = local(p, "cautions", t.lang);
  const ask = () => askMia({ context: { type: "product", id: p.id }, hello: t("mia.hello.product", { product: name }) });

  return (
    <>
      <Gallery product={p} category={category} faded={soldOut} box={gallery} sale={salePercent(v.price, v.oldPrice)} />
      <div className="flex flex-col gap-4 px-5 pt-4">
        <header className="flex flex-col gap-2">
          <p className="t-small text-text-2">{about}</p>
          <h1 className="t-h2">{name}</h1>
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className={`t-price ${v.oldPrice !== null && v.oldPrice > v.price ? "text-sale" : ""}`}>{price(v.price, t.lang)}</span>
            {v.oldPrice !== null && v.oldPrice > v.price && <s className="t-body text-text-2 tabular-nums">{price(v.oldPrice, t.lang)}</s>}
            {per && <span className="t-small text-text-2 tabular-nums">{per}</span>}
          </div>
        </header>

        {p.variants.length > 1 && (
          <div role="radiogroup" aria-label={t("product.size")}>
            <p className="t-small mb-2 text-text-2">{t("product.size")}</p>
            <div className="flex flex-wrap gap-2">
              {p.variants.map((x) => {
                const on = x.id === v.id;
                const none = available(x) === 0;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      haptic.select();
                      setChosen(x.id);
                    }}
                    className={`t-body h-11 rounded-md px-4 ${on ? "bg-surface shadow-[inset_0_0_0_1.5px_var(--accent)]" : "shadow-[inset_0_0_0_1px_var(--border)]"} ${none ? "text-text-2 line-through" : ""}`}
                  >
                    {local(x, "label", t.lang)}
                    {!on && !none && <span className="text-text-2"> · {price(x.price, t.lang)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <section className="flex flex-col gap-2 rounded-lg bg-surface px-4 py-3.5">
          <p className={`t-strong flex items-center gap-2 ${soldOut ? "text-danger" : state.state === "low" ? "text-warning" : "text-success"}`}>
            {soldOut ? <CircleAlert size={18} strokeWidth={1.75} aria-hidden="true" /> : <Check size={18} strokeWidth={1.75} aria-hidden="true" />}
            {soldOut ? t("product.sold_out") : state.state === "low" ? t("product.low", { n: state.left }) : t("product.in_stock")}
          </p>
          {free && <p className="t-small text-text-2">{t("product.free_delivery", { threshold: price(free, t.lang) })}</p>}
          <p className="t-small text-text-2">
            {t("product.returns")}
            {" · "}
            <button type="button" className="-my-2 py-2 text-accent underline" onClick={() => setTerms(true)}>
              {t("product.terms")}
            </button>
          </p>
        </section>

        {qty > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-accent-soft px-4 py-3 text-on-accent-soft">
            <span className="t-strong">{t("tab.cart")}</span>
            <Stepper qty={qty} max={available(v)} name={name} onChange={(n) => setQty(lineOf(p, v), n)} />
          </div>
        )}

        <button type="button" onClick={ask} className="t-strong -my-1 flex items-center gap-2 self-start py-2 text-accent">
          <Sparkles size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("product.ask")}
        </button>

        <Section title={t("product.desc")}>
          <p className="t-body whitespace-pre-line">{local(p, "desc", t.lang)}</p>
        </Section>
        <Section title={t("product.usage")}>
          <p className="t-body whitespace-pre-line">{local(p, "usage", t.lang)}</p>
        </Section>
        {p.ingredients.length > 0 && (
          <Section title={t("product.ingredients")}>
            <dl className="flex flex-col gap-2">
              {p.ingredients.map((i) => (
                <div key={i.name}>
                  <dt className="t-strong">{t.lang === "uk" ? i.name : i.name_en}</dt>
                  <dd className="t-small m-0 text-text-2">{t.lang === "uk" ? i.role_uk : i.role_en}</dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
        {cautions && (
          <Section title={t("product.cautions")}>
            <p className="t-body whitespace-pre-line">{cautions}</p>
          </Section>
        )}
        {similar.length > 0 && (
          <section className="pt-2">
            <h2 className="t-h2 mb-2.5">{t("product.similar")}</h2>
            <ProductStrip products={similar.slice(0, 8)} categories={categories} />
          </section>
        )}
      </div>

      <BottomSheet open={terms} onClose={() => setTerms(false)} title={t("product.returns")}>
        <p className="t-body">{t("product.terms.text")}</p>
      </BottomSheet>
      <BottomBar
        main={
          qty > 0
            ? { text: t("product.in_cart"), onClick: () => replace("/cart") }
            : {
                text: soldOut ? t("product.sold_out") : t("product.add", { price: price(v.price, t.lang) }),
                disabled: soldOut,
                onClick: () => {
                  haptic.light();
                  flyToCart(gallery.current);
                  setQty(lineOf(p, v), 1);
                  toast(t("toast.added"), "success");
                },
              }
        }
        second={soldOut && qty === 0 ? { text: t("product.alternative"), onClick: ask } : undefined}
      />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border pt-4">
      <h2 className="t-h3 mb-2">{title}</h2>
      {children}
    </section>
  );
}

function Gallery({ product: p, category, faded, box, sale }: { product: ProductDto; category?: CategoryDto; faded: boolean; box: React.RefObject<HTMLDivElement | null>; sale: number | null }) {
  const t = useT();
  const { data: favorites } = useFavorites();
  const toggle = useToggleFavorite();
  const [at, setAt] = useState(0);
  const on = favorites?.includes(p.id) ?? false;
  const images = p.images.length > 0 ? p.images : [null];
  return (
    <div className="relative">
      <div
        ref={box}
        className="no-bar flex snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
      >
        {images.map((src, i) => (
          <Photo
            key={src ?? i}
            src={src}
            width={800}
            wide={1600}
            category={category}
            alt={src ? `${local(p, "name", t.lang)}. ${t("product.photo", { n: i + 1 })}` : ""}
            eager={i === 0}
            faded={faded}
            iconSize={112}
            className="aspect-square max-h-[55vh] w-full shrink-0 snap-center"
          />
        ))}
      </div>
      <Badges product={p} sale={sale} className="absolute top-4 left-5" />
      <button
        type="button"
        aria-label={t("a11y.fav")}
        aria-pressed={on}
        onClick={() => toggle.mutate({ id: p.id, on: !on })}
        className={`absolute top-3 right-5 flex size-11 items-center justify-center rounded-full bg-surface ${on ? "text-sale" : "text-text"}`}
      >
        <Heart size={22} strokeWidth={1.75} fill={on ? "currentColor" : "none"} aria-hidden="true" />
      </button>
      {images.length > 1 && (
        <div className="absolute inset-x-0 bottom-0.5 flex justify-center">
          {images.map((src, i) => (
            <button
              key={src ?? i}
              type="button"
              aria-label={t("product.photo", { n: i + 1 })}
              aria-current={i === at}
              className="flex h-11 items-center px-2"
              onClick={() => box.current?.scrollTo({ left: i * box.current.clientWidth, behavior: calm() ? "auto" : "smooth" })}
            >
              <span className={`h-1.5 rounded-full ${i === at ? "w-[18px] bg-accent" : "w-1.5 bg-border"}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
