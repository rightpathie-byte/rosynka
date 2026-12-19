// S-FAVORITES (B-06).
import { useCatalog, useFavorites } from "../api/queries";
import { Button } from "../components/Button";
import { ProductGrid } from "../components/ProductCard";
import { Screen } from "../components/Screen";
import { Empty, GridSkeleton, Load } from "../components/States";
import { replace } from "../lib/nav";
import { useT } from "../texts";

export function Favorites() {
  const t = useT();
  const catalog = useCatalog();
  const favorites = useFavorites();
  return (
    <Screen title={t("fav.title")}>
      <Load query={favorites} skeleton={<GridSkeleton n={4} />}>
        {(ids) => (
          <Load query={catalog} skeleton={<GridSkeleton n={4} />}>
            {({ categories, products }) => {
              const saved = ids.flatMap((id) => products.find((p) => p.id === id) ?? []);
              return saved.length > 0 ? (
                <ProductGrid products={saved} categories={categories} />
              ) : (
                <Empty title={t("fav.empty")} text={t("fav.empty.hint")}>
                  <Button small onClick={() => replace("/catalog")}>
                    {t("fav.empty.button")}
                  </Button>
                </Empty>
              );
            }}
          </Load>
        )}
      </Load>
    </Screen>
  );
}
