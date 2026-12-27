// S-HOME (05-design §5.1).
import { Heart, Search } from "lucide-react";
import { useEffect } from "react";
import { prefetchCatalog, prefetchOrders, useMe, useShop } from "../api/queries";
import { MiaFace } from "../components/MiaFace";
import { Banners } from "../components/Banners";
import { Button } from "../components/Button";
import { Photo } from "../components/Photo";
import { ProductGrid, ProductStrip } from "../components/ProductCard";
import { Screen } from "../components/Screen";
import { Bone, GridSkeleton, Load } from "../components/States";
import { local } from "../lib/format";
import { go, replace } from "../lib/nav";
import { SHOP_NAME } from "../lib/shopName";
import { useT } from "../texts";
import { resetFilters } from "./Catalog";

function MiaBanner() {
  const t = useT();
  // The whole card opens the chat, like the banner above; the tap on its button comes here too.
  return (
    <section onClick={() => replace("/mia")} className="relative flex min-h-[132px] cursor-pointer justify-between overflow-hidden rounded-lg bg-accent-soft p-5 text-on-accent-soft">
      <div className="flex max-w-[62%] flex-col items-start justify-between gap-4">
        <h2 className="t-h2">{t("home.mia")}</h2>
        <Button small>{t("mia.ask")}</Button>
      </div>
      <MiaFace className="size-24 self-center rounded-bl-md" iconSize={40} />
    </section>
  );
}

export function Home() {
  const t = useT();
  const shop = useShop();
  const { data: me } = useMe();
  useEffect(() => {
    void prefetchCatalog();
    void prefetchOrders(); // the cart shows an unpaid order
  }, []);
  return (
    <Screen
      tab
      title={shop.data?.name ?? SHOP_NAME}
      aside={
        <button type="button" aria-label={t("a11y.fav")} onClick={() => go("/favorites")} className="flex size-11 items-center justify-center rounded-lg bg-surface">
          <Heart size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        {me?.mode === "demo" && (
          <button type="button" onClick={() => go("/admin")} className="t-small -mb-1 flex min-h-11 w-full items-center justify-between gap-3 rounded-md bg-accent-soft px-4 text-left text-on-accent-soft">
            {t("demo.buyer")}
            <span className="t-strong shrink-0">{t("demo.open_admin")}</span>
          </button>
        )}
        <button type="button" onClick={() => go("/search")} className="t-body flex h-[46px] w-full items-center gap-2.5 rounded-md bg-surface px-4 text-text-2">
          <Search size={18} strokeWidth={1.75} aria-hidden="true" />
          {t("home.search")}
        </button>
        <Load
          query={shop}
          skeleton={
            <>
              <Bone className="aspect-[2/1] rounded-lg" />
              <Bone className="h-[132px] rounded-lg" />
              <GridSkeleton n={4} />
            </>
          }
        >
          {({ banners, categories, hits, fresh }) => (
            <>
              <Banners banners={banners} />
              <MiaBanner />
              <nav aria-label={t("home.categories")}>
                <div className="no-bar -mx-4 flex gap-3 overflow-x-auto px-4">
                  {categories.map((c) => (
                    <button key={c.id} type="button" onClick={() => openCategory(c.id)} className="flex w-20 shrink-0 flex-col items-center gap-1.5">
                      <Photo src={c.image} width={400} category={c} iconSize={28} className="size-20 rounded-lg" />
                      <span className="t-caption w-full truncate text-center">{local(c, "name", t.lang)}</span>
                    </button>
                  ))}
                </div>
              </nav>
              {hits.length > 0 && (
                <section id="hits">
                  <header className="mb-2.5 flex items-baseline justify-between">
                    <h2 className="t-h2">{t("home.hits")}</h2>
                    <button type="button" className="t-body -my-2 py-2 pl-4 text-accent" onClick={() => openCategory(null)}>
                      {t("home.all")}
                    </button>
                  </header>
                  <ProductGrid products={hits} categories={categories} />
                </section>
              )}
              {fresh.length > 0 && (
                <section>
                  <h2 className="t-h2 mb-2.5">{t("home.fresh")}</h2>
                  <ProductStrip products={fresh} categories={categories} />
                </section>
              )}
            </>
          )}
        </Load>
      </div>
    </Screen>
  );
}

function openCategory(id: string | null): void {
  resetFilters();
  replace(id ? `/catalog/${id}` : "/catalog");
}
