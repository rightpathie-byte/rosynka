// S-ADM-PRODUCTS (F-A3): every product, also the hidden ones.
import { Plus } from "lucide-react";
import { useState } from "react";
import type { AdminProductRow, AdminProductsDto } from "../../../../shared/types";
import { useAdminProducts, useSetVisible } from "../../api/admin";
import { Button } from "../../components/Button";
import { Chip, ChipLine } from "../../components/Chip";
import { BOX } from "../../components/Field";
import { Photo } from "../../components/Photo";
import { ProductsSwitch } from "../../components/ProductsSwitch";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { Knob } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { local, price } from "../../lib/format";
import { go } from "../../lib/nav";
import { createStore } from "../../lib/store";
import { haptic } from "../../lib/telegram";
import { useT } from "../../texts";

const view = createStore<{ q: string; category: string | null }>({ q: "", category: null });

export function AdminProducts() {
  const t = useT();
  const products = useAdminProducts();
  return (
    <Screen
      tab
      title={t("adm.tab.products")}
      aside={
        <Button small onClick={() => go("/admin/products/new")}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          {t("adm.prod.add")}
        </Button>
      }
    >
      <ProductsSwitch />
      <Load query={products} skeleton={<RowsSkeleton n={6} className="h-[76px]" />}>
        {(d) => <List {...d} />}
      </Load>
    </Screen>
  );
}

function List({ categories, products }: AdminProductsDto) {
  const t = useT();
  const { q, category } = view.use();
  const words = q.trim().toLowerCase();
  const shown = products.filter((p) => (category === null || p.categoryId === category) && (words === "" || `${p.nameUk} ${p.nameEn}`.toLowerCase().includes(words)));
  return (
    <>
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={t("adm.prod.search")}
        placeholder={t("adm.prod.search")}
        className={`${BOX} mb-3 h-[46px] border-border bg-surface`}
        value={q}
        onChange={(e) => view.set((v) => ({ ...v, q: e.target.value }))}
      />
      <div className="mb-3">
        <ChipLine>
          <Chip on={category === null} onClick={() => view.set((v) => ({ ...v, category: null }))}>
            {t("adm.prod.all")}
          </Chip>
          {categories.map((c) => (
            <Chip key={c.id} on={category === c.id} onClick={() => view.set((v) => ({ ...v, category: c.id }))}>
              {local(c, "name", t.lang) || c.nameUk}
            </Chip>
          ))}
        </ChipLine>
      </div>
      <p className="t-caption mb-2 text-text-2">{t.plural("adm.prod.count", shown.length)}</p>
      {shown.length === 0 ? (
        <Empty title={t("adm.empty")} />
      ) : (
        <ul className="overflow-hidden rounded-lg bg-surface">
          {shown.map((p) => (
            <Row key={p.id} p={p} category={categories.find((c) => c.id === p.categoryId)} />
          ))}
        </ul>
      )}
    </>
  );
}

function Row({ p, category }: { p: AdminProductRow; category: AdminProductsDto["categories"][number] | undefined }) {
  const t = useT();
  const { mutate } = useSetVisible();
  const [asking, setAsking] = useState(false);
  const name = local(p, "name", t.lang) || p.nameUk;
  const toggle = async () => {
    haptic.select();
    if (!p.visible) return mutate({ id: p.id, visible: true });
    if (asking) return;
    setAsking(true);
    const answer = await ask({ title: t("adm.prod.hide", { name }), lines: [t("adm.prod.hide.text")], ok: t("adm.prod.hide.yes"), other: t("adm.no") });
    setAsking(false);
    if (answer === "ok") mutate({ id: p.id, visible: false });
  };
  return (
    <li className="flex items-center border-b border-border last:border-0">
      <button type="button" className={`flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left ${p.visible ? "" : "opacity-60"}`} onClick={() => go(`/admin/products/${p.id}`)}>
        <Photo src={p.image} width={160} category={category} iconSize={20} className="size-12 shrink-0 rounded-sm" />
        <span className="min-w-0 flex-1">
          <span className="t-small line-clamp-2">{name}</span>
          <span className="t-caption block text-text-2">
            {p.more ? t("adm.prod.from", { price: price(p.price, t.lang) }) : price(p.price, t.lang)}
            {" · "}
            <span className={p.stock === 0 && p.visible ? "text-danger" : ""}>{t("adm.prod.stock", { n: p.stock })}</span>
          </span>
          {p.nameEn === "" && <span className="t-caption block text-warning">{t("adm.prod.untranslated")}</span>}
        </span>
      </button>
      <button type="button" role="switch" aria-checked={p.visible} aria-label={`${t("adm.prod.visible")}: ${name}`} className="flex min-h-14 shrink-0 items-center px-3" onClick={() => void toggle()}>
        <Knob on={p.visible} />
      </button>
    </li>
  );
}
