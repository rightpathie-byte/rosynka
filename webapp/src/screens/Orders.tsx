// S-ORDERS (B-11).
import { useOrders, useShop } from "../api/queries";
import { Button } from "../components/Button";
import { Photo } from "../components/Photo";
import { Screen } from "../components/Screen";
import { Empty, Load, RowsSkeleton } from "../components/States";
import { StatusPill } from "../components/StatusPill";
import { date, price } from "../lib/format";
import { go, replace } from "../lib/nav";
import { useT } from "../texts";

export function Orders() {
  const t = useT();
  const orders = useOrders();
  return (
    <Screen title={t("orders.title")}>
      <Load query={orders} skeleton={<RowsSkeleton className="h-32" />}>
        {(list) =>
          list.length === 0 ? (
            <Empty title={t("orders.empty")} text={t("orders.empty.hint")}>
              <Button small onClick={() => replace("/")}>
                {t("cart.to_hits")}
              </Button>
            </Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {list.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => go(`/orders/${o.id}`)} className="flex w-full flex-col gap-3 rounded-lg bg-surface p-4 text-left">
                    <span className="flex w-full items-start justify-between gap-3">
                      <span>
                        <span className="t-strong block">{t("order.no", { no: o.no })}</span>
                        <span className="t-small block text-text-2">{date(o.createdAt, t.lang)}</span>
                      </span>
                      <StatusPill status={o.status} />
                    </span>
                    <span className="flex w-full items-end justify-between gap-3">
                      <span className="flex gap-1.5">
                        {o.items.slice(0, 4).map((i) => (
                          <ItemPhoto key={i.variantId} productId={i.productId} image={i.image} />
                        ))}
                      </span>
                      <span className="t-strong tabular-nums">{price(o.total, t.lang)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </Load>
    </Screen>
  );
}

/** An order keeps no category: the pad comes from the catalog, if the product is still there. */
export function ItemPhoto({ image, productId, size = "size-12" }: { image: string | null; productId: string; size?: string }) {
  const { data: shop } = useShop();
  const card = [...(shop?.hits ?? []), ...(shop?.fresh ?? [])].find((p) => p.id === productId);
  return <Photo src={image} width={160} category={shop?.categories.find((c) => c.id === card?.categoryId)} iconSize={20} className={`${size} shrink-0 rounded-sm`} />;
}
