// Bubbles of a chat and the products under them: the buyer's chat with Mia and the team's view of it.
import { Check, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { CardDto, CategoryDto, MiaMessageDto, MiaPick } from "../../../shared/types";
import { availability, available } from "../../../src/shop/stock";
import { lineOf, setQty, useCart } from "../api/cart";
import { useCatalog } from "../api/queries";
import { local, price } from "../lib/format";
import { go } from "../lib/nav";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";
import { Photo } from "./Photo";

export function Bubble({ mine = false, children }: { mine?: boolean; children: ReactNode }) {
  return <div className={`t-body max-w-[85%] rounded-md px-3.5 py-2.5 break-words whitespace-pre-line ${mine ? "self-end rounded-br-[4px] bg-accent text-on-accent" : "self-start rounded-bl-[4px] bg-surface"}`}>{children}</div>;
}

/** «Мія пише…» */
export function Typing({ label }: { label: string }) {
  return (
    <Bubble>
      <span role="status" aria-label={label} className="flex h-6 items-center px-3 text-text-2">
        <span className="pulse-dots" aria-hidden="true" />
      </span>
    </Bubble>
  );
}

/** One message with its products; `side` says whose words stand on the right. */
export function Message({ message: m, products, side, shop = true, who }: { message: MiaMessageDto; products: readonly CardDto[]; side: "buyer" | "team"; shop?: boolean; who?: string }) {
  if (m.role === "system") return <p className="t-caption self-center px-4 text-center text-text-2">{m.text}</p>;
  return (
    <>
      {who && <span className={`t-caption -mb-1.5 text-text-2 ${(m.role === "user") === (side === "buyer") ? "self-end" : ""}`}>{who}</span>}
      <Bubble mine={(m.role === "user") === (side === "buyer")}>{m.text}</Bubble>
      <Picks picks={m.picks} products={products} shop={shop} />
    </>
  );
}

function Picks({ picks, products, shop }: { picks: readonly MiaPick[]; products: readonly CardDto[]; shop: boolean }) {
  const t = useT();
  const { data: catalog } = useCatalog();
  const { data: cart } = useCart();
  // Sold out or taken off the shelf since then: only what there is now.
  const rows = picks.flatMap(({ productId, variantId }) => {
    const p = products.find((x) => x.id === productId);
    const v = p && (p.variants.find((x) => x.id === variantId) ?? p.variants[0]);
    return p && v ? [{ p, v, inCart: !!cart?.items.some((i) => i.variantId === v.id && i.qty > 0 && i.state !== "gone") }] : [];
  });
  if (rows.length === 0) return null;
  const missing = rows.filter((r) => !r.inCart && available(r.v) > 0);
  const add = (list: typeof rows) => {
    haptic.light();
    for (const r of list) setQty(lineOf(r.p, r.v), 1);
  };
  return (
    <div className="flex w-full flex-col gap-2">
      {rows.map((r, i) => (
        <PickRow key={r.v.id} {...r} order={i} shop={shop} category={catalog?.categories.find((c) => c.id === r.p.categoryId)} onAdd={() => add([r])} />
      ))}
      {shop && rows.length > 1 && missing.length > 1 && (
        <button type="button" className="t-strong flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-soft px-4 text-on-accent-soft" onClick={() => add(missing)}>
          {t("mia.add_all", { total: price(missing.reduce((n, r) => n + r.v.price, 0), t.lang) })}
        </button>
      )}
    </div>
  );
}

function PickRow({ p, v, inCart, order, shop, category, onAdd }: { p: CardDto; v: CardDto["variants"][number]; inCart: boolean; order: number; shop: boolean; category: CategoryDto | undefined; onAdd: () => void }) {
  const t = useT();
  const name = local(p, "name", t.lang);
  const left = available(v);
  const state = availability(v);
  return (
    <article className="pick relative flex items-center gap-3 rounded-lg bg-surface p-2 pr-3" style={{ animationDelay: `${order * 60}ms` }}>
      <Photo src={p.image} width={160} category={category} faded={left === 0} className="size-16 shrink-0 rounded-sm" />
      <div className="min-w-0 flex-1">
        <a
          href={`#/product/${p.id}`}
          className="t-small line-clamp-2 after:absolute after:inset-0"
          onClick={(e) => {
            e.preventDefault();
            go(`/product/${p.id}`);
          }}
        >
          {name}
        </a>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="t-strong tabular-nums">{price(v.price, t.lang)}</span>
          <span className="t-caption text-text-2">{state.state === "sold_out" ? t("product.none") : local(v, "label", t.lang)}</span>
        </p>
      </div>
      {shop &&
        (inCart ? (
          <span className="t-caption flex shrink-0 items-center gap-1 text-accent">
            <Check size={16} strokeWidth={2} aria-hidden="true" />
            {t("mia.in_cart")}
          </span>
        ) : (
          left > 0 && (
            <button type="button" className="relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent" aria-label={t("a11y.add", { name })} onClick={onAdd}>
              <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )
        ))}
    </article>
  );
}
