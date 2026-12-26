// S-ADM-STOCK (F-A4): the number of every variant, saved by itself.
import { Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MAX_STOCK } from "../../../../shared/constants";
import type { StockRowDto } from "../../../../shared/types";
import { availability } from "../../../../src/shop/stock";
import { saveStock, useStock } from "../../api/admin";
import { Chip, ChipLine } from "../../components/Chip";
import { BOX } from "../../components/Field";
import { ProductsSwitch } from "../../components/ProductsSwitch";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { local } from "../../lib/format";
import { createStore } from "../../lib/store";
import { haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT } from "../../texts";
import { ItemPhoto } from "../Orders";

const FILTERS = ["all", "low", "sold_out"] as const;
type Filter = (typeof FILTERS)[number];
export const stockFilter = createStore<Filter>("all");
/** Several taps on «+» are one change. */
const SAVE_MS = 700;

/** Nobody sells a hidden product, so it does not run out either. */
const fits = (r: StockRowDto, f: Filter) => f === "all" || (r.visible && availability(r).state === f);

export function AdminStock() {
  const t = useT();
  const stock = useStock();
  const filter = stockFilter.use();
  return (
    <Screen tab title={t("adm.tab.stock")}>
      <ProductsSwitch />
      <div className="mb-4">
        <ChipLine>
          {FILTERS.map((f) => (
            <Chip key={f} on={filter === f} onClick={() => stockFilter.set(f)}>
              {t(`adm.stock.${f}`)}
            </Chip>
          ))}
        </ChipLine>
      </div>
      <Load query={stock} skeleton={<RowsSkeleton n={6} className="h-[76px]" />}>
        {(rows) => <Rows key={filter} rows={rows} filter={filter} />}
      </Load>
    </Screen>
  );
}

function Rows({ rows, filter }: { rows: StockRowDto[]; filter: Filter }) {
  const t = useT();
  // Chosen once: a row must not run away from under the finger when its number leaves the filter.
  const [ids] = useState(() => new Set(rows.filter((r) => fits(r, filter)).map((r) => r.variantId)));
  const shown = useMemo(() => rows.filter((r) => ids.has(r.variantId) || fits(r, filter)), [rows, ids, filter]);
  if (shown.length === 0) return <Empty title={t("adm.empty")} />;
  return (
    <ul className="overflow-hidden rounded-lg bg-surface">
      {shown.map((r) => (
        <Row key={r.variantId} row={r} />
      ))}
    </ul>
  );
}

const ROUND = "flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2";

function Row({ row }: { row: StockRowDto }) {
  const t = useT();
  const name = `${local(row, "name", t.lang)}, ${local(row, "label", t.lang)}`;
  /** What is on the screen while it differs from the shop; null = the shop's number. */
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef(0);
  const saving = useRef(false);
  const live = useRef({ row, draft });
  live.current = { row, draft };

  const save = async () => {
    clearTimeout(timer.current);
    const { row: now, draft: typed } = live.current;
    if (typed === null || saving.current) return;
    const n = typed === "" ? now.stock : Number(typed);
    if (n === now.stock) return setDraft(null);
    if (n < now.reserved) {
      haptic.warning();
      toast(t("adm.stock.reserve", { n: now.reserved }), "error");
      return setDraft(null);
    }
    saving.current = true;
    const saved = await saveStock(now, n);
    saving.current = false;
    // Changed again while it was being saved: that one goes next, over the number just written.
    if (saved !== null && live.current.draft !== typed) timer.current = window.setTimeout(() => void save(), SAVE_MS);
    else setDraft(null);
  };
  const latest = useRef(save);
  latest.current = save;
  // Leaving the screen does not lose the last tap.
  useEffect(() => () => void latest.current(), []);

  const step = (by: number) => {
    const n = Number(draft || row.stock) + by;
    if (n < row.reserved || n > MAX_STOCK) {
      haptic.warning();
      if (row.reserved > 0 && by < 0) toast(t("adm.stock.reserve", { n: row.reserved }));
      return;
    }
    haptic.light();
    setDraft(String(n));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void latest.current(), SAVE_MS);
  };

  const { state } = availability(row);
  return (
    <li className={`flex items-center gap-3 border-b border-border px-3 py-3 last:border-0 ${row.visible ? "" : "opacity-60"}`}>
      <ItemPhoto image={row.image} productId={row.productId} size="size-11" />
      <div className="min-w-0 flex-1">
        <p className="t-small line-clamp-2">{local(row, "name", t.lang)}</p>
        <p className="t-caption text-text-2">
          {local(row, "label", t.lang)}
          {row.reserved > 0 && ` · ${t("adm.stock.reserved", { n: row.reserved })}`}
          {!row.visible && ` · ${t("adm.stock.hidden")}`}
        </p>
        {row.visible && state !== "in_stock" && <p className={`t-caption mt-0.5 ${state === "low" ? "text-warning" : "text-danger"}`}>{t(`adm.stock.is.${state}`)}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label={name}>
        <button type="button" className={ROUND} aria-label={t("a11y.less")} onClick={() => step(-1)}>
          <Minus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <input
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          aria-label={name}
          className={`${BOX} h-11 w-14! shrink-0 border-border px-1! text-center tabular-nums`}
          value={draft ?? String(row.stock)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            clearTimeout(timer.current);
            setDraft(e.target.value.replace(/\D/g, "").slice(0, String(MAX_STOCK).length));
          }}
          onBlur={() => void save()}
        />
        <button type="button" className={ROUND} aria-label={t("a11y.more")} onClick={() => step(1)}>
          <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
