// Categories (F-A3): name, icon, order; only an empty one can be deleted.
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useState } from "react";
import { CATEGORY_ICONS } from "../../../../shared/constants";
import type { AdminCategoryDto } from "../../../../shared/types";
import { changeCategory, useAdminProducts } from "../../api/admin";
import { BottomSheet } from "../../components/BottomSheet";
import { Button } from "../../components/Button";
import { TextField } from "../../components/Field";
import { categoryIcon } from "../../components/Photo";
import { Screen } from "../../components/Screen";
import { Load, RowsSkeleton } from "../../components/States";
import { local } from "../../lib/format";
import { move } from "../../lib/productForm";
import { haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT } from "../../texts";

type Draft = { id: string | null; nameUk: string; nameEn: string; icon: (typeof CATEGORY_ICONS)[number]; products: number };
const NEW: Draft = { id: null, nameUk: "", nameEn: "", icon: "droplet", products: 0 };

export function AdminCategories() {
  const t = useT();
  const list = useAdminProducts();
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <Screen
      title={t("adm.cat")}
      aside={
        <Button small aria-label={t("adm.cat.add")} onClick={() => setDraft(NEW)}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </Button>
      }
    >
      <Load query={list} skeleton={<RowsSkeleton n={6} className="h-14" />}>
        {({ categories }) => <Rows categories={categories} onOpen={setDraft} />}
      </Load>
      <Editor draft={draft} onChange={setDraft} />
    </Screen>
  );
}

function Rows({ categories, onOpen }: { categories: AdminCategoryDto[]; onOpen: (d: Draft) => void }) {
  const t = useT();
  /** The order while it is being saved. */
  const [ids, setIds] = useState<string[] | null>(null);
  const shown = ids ? ids.map((id) => categories.find((c) => c.id === id)).filter((c) => c !== undefined) : categories;
  const step = async (i: number, by: number) => {
    haptic.select();
    const next = move(shown.map((c) => c.id), i, i + by);
    setIds(next);
    await changeCategory("PUT", "/order", { ids: next });
    setIds(null);
  };
  return (
    <ul className="overflow-hidden rounded-lg bg-surface">
      {shown.map((c, i) => {
        const Icon = categoryIcon(c.icon);
        const name = local(c, "name", t.lang) || c.nameUk;
        return (
          <li key={c.id} className="flex items-center border-b border-border pr-1 last:border-0">
            <button type="button" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 pl-4 text-left" onClick={() => onOpen({ ...c, icon: CATEGORY_ICONS.find((x) => x === c.icon) ?? "droplet" })}>
              <Icon size={22} strokeWidth={1.5} className="shrink-0 text-accent" aria-hidden="true" />
              <span className="min-w-0">
                <span className="t-body block truncate">{name}</span>
                <span className="t-caption block text-text-2">
                  {t.plural("adm.prod.count", c.products)}
                  {c.nameEn === "" && ` · ${t("adm.prod.untranslated")}`}
                </span>
              </span>
            </button>
            {([-1, 1] as const).map((by) => {
              const Arrow = by < 0 ? ChevronUp : ChevronDown;
              return (
                <button key={by} type="button" aria-label={t(by < 0 ? "adm.cat.up" : "adm.cat.down", { name })} disabled={ids !== null || !shown[i + by]} className="flex size-11 shrink-0 items-center justify-center text-text-2 disabled:opacity-30" onClick={() => void step(i, by)}>
                  <Arrow size={20} strokeWidth={1.75} aria-hidden="true" />
                </button>
              );
            })}
          </li>
        );
      })}
    </ul>
  );
}

function Editor({ draft, onChange }: { draft: Draft | null; onChange: (d: Draft | null) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const run = async (action: Promise<boolean>) => {
    setBusy(true);
    const done = await action;
    setBusy(false);
    if (done) onChange(null);
  };
  const d = draft ?? NEW;
  const save = () => {
    const { nameUk, nameEn, icon } = d;
    void run(changeCategory(d.id === null ? "POST" : "PUT", d.id === null ? "" : `/${encodeURIComponent(d.id)}`, { nameUk, nameEn, icon }));
  };
  return (
    <BottomSheet
      open={draft !== null}
      onClose={() => onChange(null)}
      title={t(d.id === null ? "adm.cat.new" : "adm.cat.edit")}
      footer={
        <div className="flex flex-col gap-2">
          <Button block loading={busy} disabled={d.nameUk.trim() === ""} onClick={save}>
            {t("adm.save")}
          </Button>
          {d.id !== null && (
            <Button block look="danger" disabled={busy} onClick={() => (d.products > 0 ? (haptic.warning(), toast(t("adm.cat.busy"), "error")) : void run(changeCategory("DELETE", `/${encodeURIComponent(d.id!)}`)))}>
              {t("adm.cat.delete")}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField label={t("adm.cat.name_uk")} required maxLength={40} value={d.nameUk} onChange={(nameUk) => onChange({ ...d, nameUk })} />
        <TextField label={t("adm.cat.name_en")} maxLength={40} value={d.nameEn} onChange={(nameEn) => onChange({ ...d, nameEn })} />
        <div role="radiogroup" aria-label={t("adm.cat.icon")}>
          <p className="t-small mb-2">{t("adm.cat.icon")}</p>
          <div className="grid grid-cols-8 gap-1">
            {CATEGORY_ICONS.map((icon, i) => {
              const Icon = categoryIcon(icon);
              const on = d.icon === icon;
              return (
                <button key={icon} type="button" role="radio" aria-checked={on} aria-label={t("adm.cat.icon.n", { n: i + 1 })} className={`flex aspect-square items-center justify-center rounded-md ${on ? "bg-accent text-on-accent" : ""}`} onClick={() => (haptic.select(), onChange({ ...d, icon }))}>
                  <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
