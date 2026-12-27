// S-CATALOG: categories, filters and sorting on the phone, without requests (B-03).
import { ArrowUpDown, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CONCERNS, SKIN_TYPES } from "../../../shared/constants";
import type { CardDto, CategoryDto } from "../../../shared/types";
import { useCatalog } from "../api/queries";
import { BottomSheet } from "../components/BottomSheet";
import { Button } from "../components/Button";
import { Chip, ChipLine } from "../components/Chip";
import { BOX } from "../components/Field";
import { ProductGrid } from "../components/ProductCard";
import { Screen } from "../components/Screen";
import { Empty, GridSkeleton, Load } from "../components/States";
import { applyFilters, countFilters, NO_FILTERS, SORTS, type Filters } from "../lib/filters";
import { local } from "../lib/format";
import { replace } from "../lib/nav";
import { createStore } from "../lib/store";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";

const PAGE = 12;

/** Outlives the screen: «back» from a product finds the list as it was. The category lives in the address. */
const filterStore = createStore<Filters>(NO_FILTERS);
const shownStore = createStore(PAGE);

export function resetFilters(): void {
  filterStore.set(NO_FILTERS);
  shownStore.set(PAGE);
}

const change = (patch: Partial<Filters>) => {
  shownStore.set(PAGE);
  filterStore.set((f) => ({ ...f, ...patch }));
};
const openCategory = (id: string | null) => {
  shownStore.set(PAGE);
  replace(id ? `/catalog/${encodeURIComponent(id)}` : "/catalog");
};

export function Catalog({ category }: { category: string | null }) {
  const t = useT();
  const catalog = useCatalog();
  return (
    <Screen tab title={t("tab.catalog")}>
      <Load query={catalog} skeleton={<GridSkeleton />}>
        {({ categories, products }) => <List categories={categories} products={products} category={categories.some((c) => c.id === category) ? category : null} />}
      </Load>
    </Screen>
  );
}

function List({ categories, products, category }: { categories: CategoryDto[]; products: CardDto[]; category: string | null }) {
  const t = useT();
  const stored = filterStore.use();
  const shown = shownStore.use();
  const [sheet, setSheet] = useState<"filters" | "sort" | null>(null);
  const filters = useMemo(() => ({ ...stored, category }), [stored, category]);
  const found = useMemo(() => applyFilters(products, filters), [products, filters]);
  const on = countFilters(filters);

  const end = useRef<HTMLDivElement>(null);
  const more = found.length > shown;
  useEffect(() => {
    if (!more || !end.current) return;
    const watch = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && shownStore.set((n) => n + PAGE), { rootMargin: "600px" });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, shown]);

  return (
    <div className="flex flex-col gap-3">
      <ChipLine>
        <Chip on={category === null} onClick={() => openCategory(null)}>
          {t("catalog.all")}
        </Chip>
        {categories.map((c) => (
          <Chip key={c.id} on={category === c.id} onClick={() => openCategory(c.id)}>
            {local(c, "name", t.lang)}
          </Chip>
        ))}
      </ChipLine>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setSheet("filters")} className={`t-small flex h-11 items-center gap-2 ${on ? "font-semibold text-accent" : ""}`}>
          <SlidersHorizontal size={18} strokeWidth={1.75} aria-hidden="true" />
          {on ? t("catalog.filters.n", { n: on }) : t("catalog.filters")}
        </button>
        <button type="button" onClick={() => setSheet("sort")} aria-label={t("catalog.sort")} className="t-small flex h-11 min-w-0 items-center gap-2">
          <ArrowUpDown size={18} strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">{t(`catalog.sort.${filters.sort}`)}</span>
        </button>
      </div>
      {found.length === 0 ? (
        <Empty title={t("catalog.empty")} text={t("catalog.empty.hint")}>
          <Button
            look="plain"
            small
            onClick={() => {
              resetFilters();
              openCategory(null);
            }}
          >
            {t("catalog.reset")}
          </Button>
          <Button small onClick={() => replace("/mia")}>
            {t("mia.ask")}
          </Button>
        </Empty>
      ) : (
        <ProductGrid products={found.slice(0, shown)} categories={categories} />
      )}
      <div ref={end} />
      <FilterSheet open={sheet === "filters"} onClose={() => setSheet(null)} now={filters} categories={categories} products={products} />
      <BottomSheet open={sheet === "sort"} onClose={() => setSheet(null)} title={t("catalog.sort")}>
        <div role="radiogroup" className="flex flex-col">
          {SORTS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={filters.sort === s}
              className={`flex h-12 items-center border-b border-border text-left ${filters.sort === s ? "t-strong text-accent" : "t-body"}`}
              onClick={() => {
                haptic.select();
                change({ sort: s });
                setSheet(null);
              }}
            >
              {t(`catalog.sort.${s}`)}
            </button>
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}

interface SheetProps {
  open: boolean;
  onClose: () => void;
  now: Filters;
  categories: CategoryDto[];
  products: CardDto[];
}

const toggle = <T,>(list: readonly T[], x: T): T[] => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

function FilterSheet({ open, onClose, now, categories, products }: SheetProps) {
  const t = useT();
  const [draft, setDraft] = useState(now);
  const [opened, setOpened] = useState(open);
  // Opened again: from what is on the screen, not from what was left last time.
  if (open !== opened) {
    setOpened(open);
    if (open) setDraft(now);
  }
  const set = (patch: Partial<Filters>) => setDraft((d) => ({ ...d, ...patch }));
  const n = useMemo(() => (open ? applyFilters(products, draft).length : 0), [open, products, draft]);
  const uah = (v: number | null) => (v === null ? "" : String(v / 100));
  const toMinor = (s: string) => {
    const digits = s.replace(/\D/g, "").slice(0, 6);
    return digits ? Number(digits) * 100 : null;
  };
  const group = "mb-5 border-0 p-0";
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t("catalog.filters")}
      footer={
        <div className="flex gap-2">
          <Button look="plain" onClick={() => setDraft({ ...NO_FILTERS, sort: draft.sort })}>
            {t("catalog.reset")}
          </Button>
          <Button
            className="flex-1 px-3!"
            onClick={() => {
              const { category, ...rest } = draft;
              change(rest);
              if (category !== now.category) openCategory(category);
              onClose();
            }}
          >
            {t.plural("catalog.show", n)}
          </Button>
        </div>
      }
    >
      <fieldset className={group}>
        <legend className="t-strong mb-2">{t("catalog.category")}</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Chip key={c.id} surface="bg-surface-2" on={draft.category === c.id} onClick={() => set({ category: draft.category === c.id ? null : c.id })}>
              {local(c, "name", t.lang)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="t-strong mb-2">{t("catalog.skin")}</legend>
        <div className="flex flex-wrap gap-2">
          {SKIN_TYPES.map((s) => (
            <Chip key={s} surface="bg-surface-2" on={draft.skin.includes(s)} onClick={() => set({ skin: toggle(draft.skin, s) })}>
              {t(`skin.${s}`)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="t-strong mb-2">{t("catalog.concern")}</legend>
        <div className="flex flex-wrap gap-2">
          {CONCERNS.map((c) => (
            <Chip key={c} surface="bg-surface-2" on={draft.concerns.includes(c)} onClick={() => set({ concerns: toggle(draft.concerns, c) })}>
              {t(`concern.${c}`)}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className={group}>
        <legend className="t-strong mb-2">{t("catalog.price")}</legend>
        <div className="flex gap-3">
          {(["priceFrom", "priceTo"] as const).map((key) => (
            <label key={key} className="t-small flex min-w-0 flex-1 items-center gap-2 text-text-2">
              {t(key === "priceFrom" ? "catalog.price.from" : "catalog.price.to")}
              <input inputMode="numeric" className={`${BOX} h-11 min-w-0 border-border`} value={uah(draft[key])} onChange={(e) => set({ [key]: toMinor(e.target.value) })} />
            </label>
          ))}
        </div>
      </fieldset>
      <Chip surface="bg-surface-2" on={draft.inStock} onClick={() => set({ inStock: !draft.inStock })}>
        {t("catalog.in_stock")}
      </Chip>
    </BottomSheet>
  );
}
