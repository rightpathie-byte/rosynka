// A product in a grid or a strip (05-design §4).
import { Plus } from "lucide-react";
import { useRef } from "react";
import { BADGES, inMask } from "../../../shared/constants";
import type { CardDto, CategoryDto } from "../../../shared/types";
import { salePercent } from "../../../src/shop/pricing";
import { available } from "../../../src/shop/stock";
import { lineOf, setQty, useCart } from "../api/cart";
import { cardVariant } from "../lib/filters";
import { local, price } from "../lib/format";
import { flyToCart } from "../lib/motion";
import { go } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";
import { Photo } from "./Photo";
import { Stepper } from "./Stepper";

export function Badges({ product, sale, className = "" }: { product: Pick<CardDto, "badges">; sale: number | null; className?: string }) {
  const t = useT();
  const base = "t-caption rounded-sm px-2 py-1";
  return (
    <div className={`pointer-events-none flex flex-wrap gap-1 ${className}`}>
      {sale !== null && <span className={`${base} bg-sale text-on-accent`}>{t("badge.sale", { p: sale })}</span>}
      {inMask(BADGES, product.badges, "hit") && <span className={`${base} bg-surface text-accent`}>{t("badge.hit")}</span>}
      {inMask(BADGES, product.badges, "new") && <span className={`${base} bg-accent-soft text-on-accent-soft`}>{t("badge.new")}</span>}
    </div>
  );
}

export function ProductCard({ product, categories, eager }: { product: CardDto; categories: readonly CategoryDto[]; eager?: boolean }) {
  const t = useT();
  const photo = useRef<HTMLDivElement>(null);
  const { data: cart } = useCart();
  const v = cardVariant(product);
  const left = available(v);
  const name = local(product, "name", t.lang);
  const qty = cart?.items.find((i) => i.variantId === v.id && i.state !== "gone")?.qty ?? 0;
  return (
    <article className="relative flex flex-col rounded-lg bg-surface p-2">
      <div ref={photo} className="aspect-square overflow-hidden rounded-sm">
        <Photo src={product.image} width={400} category={categories.find((c) => c.id === product.categoryId)} eager={eager} faded={left === 0} className="size-full" />
      </div>
      <Badges product={product} sale={salePercent(v.price, v.oldPrice)} className="absolute top-3 left-3 max-w-[70%]" />
      <h3 className="t-small mt-2 px-1">
        {/* The whole card opens the product; the buttons lie above this link. */}
        <a
          href={`#/product/${product.id}`}
          className="line-clamp-2 min-h-[2.8em] after:absolute after:inset-0"
          onClick={(e) => {
            e.preventDefault();
            go(`/product/${product.id}`);
          }}
        >
          {name}
        </a>
      </h3>
      <div className="mt-1 flex min-h-9 flex-wrap items-center justify-between gap-x-1 gap-y-1 pl-1">
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="t-strong tabular-nums">{price(v.price, t.lang)}</span>
          {v.oldPrice !== null && v.oldPrice > v.price && <s className="t-caption text-text-2 tabular-nums">{price(v.oldPrice, t.lang)}</s>}
        </span>
        <span className="relative z-[1] ml-auto">
          {left === 0 && qty === 0 ? (
            <span className="t-small text-text-2">{t("product.none")}</span>
          ) : qty > 0 ? (
            <Stepper qty={qty} max={left} name={name} onChange={(n) => setQty(lineOf(product, v), n)} />
          ) : (
            <button
              type="button"
              className="flex size-9 items-center justify-center rounded-full bg-accent text-on-accent"
              aria-label={t("a11y.add", { name })}
              onClick={() => {
                haptic.light();
                flyToCart(photo.current);
                setQty(lineOf(product, v), 1);
              }}
            >
              <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
    </article>
  );
}

export const GRID = "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3";

export function ProductGrid({ products, categories }: { products: readonly CardDto[]; categories: readonly CategoryDto[] }) {
  return (
    <div className={GRID}>
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} categories={categories} eager={i < 4} />
      ))}
    </div>
  );
}

/** A horizontal strip («Новинки», «Вам може сподобатись»). */
export function ProductStrip({ products, categories }: { products: readonly CardDto[]; categories: readonly CategoryDto[] }) {
  return (
    <div className="no-bar -mx-5 flex gap-3 overflow-x-auto px-5">
      {products.map((p) => (
        <div key={p.id} className="w-[168px] shrink-0">
          <ProductCard product={p} categories={categories} />
        </div>
      ))}
    </div>
  );
}
