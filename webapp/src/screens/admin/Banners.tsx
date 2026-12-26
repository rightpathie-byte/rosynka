// Banners of the first screen (F-A11).
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useState } from "react";
import type { BannerDto } from "../../../../shared/types";
import { changeBanner, useAdminBanners, useAdminProducts } from "../../api/admin";
import { BottomSheet } from "../../components/BottomSheet";
import { Button } from "../../components/Button";
import { TextField } from "../../components/Field";
import { LinkPicker, linkReady } from "../../components/LinkPicker";
import { Photo } from "../../components/Photo";
import { PhotoGrid } from "../../components/PhotoGrid";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { ask } from "../../lib/dialog";
import { local } from "../../lib/format";
import { move } from "../../lib/productForm";
import { haptic } from "../../lib/telegram";
import { useT } from "../../texts";

type Draft = Omit<BannerDto, "id"> & { id: string | null };
const NEW: Draft = { id: null, image: "", titleUk: "", titleEn: "", link: "/" };

export function AdminBanners() {
  const t = useT();
  const banners = useAdminBanners();
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <Screen
      title={t("adm.ban")}
      aside={
        <Button small aria-label={t("adm.ban.add")} onClick={() => setDraft(NEW)}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </Button>
      }
    >
      <Load query={banners} skeleton={<RowsSkeleton n={3} className="h-20" />}>
        {({ banners: list }) => (list.length === 0 ? <Empty title={t("adm.empty")} /> : <Rows list={list} onOpen={setDraft} />)}
      </Load>
      <Editor draft={draft} uploads={banners.data?.uploads ?? false} onChange={setDraft} />
    </Screen>
  );
}

function Rows({ list, onOpen }: { list: BannerDto[]; onOpen: (d: Draft) => void }) {
  const t = useT();
  const [ids, setIds] = useState<string[] | null>(null);
  const shown = ids ? ids.map((id) => list.find((b) => b.id === id)).filter((b) => b !== undefined) : list;
  const step = async (i: number, by: number) => {
    haptic.select();
    const next = move(shown.map((b) => b.id), i, i + by);
    setIds(next);
    await changeBanner("PUT", "/order", { ids: next });
    setIds(null);
  };
  return (
    <ul className="overflow-hidden rounded-lg bg-surface">
      {shown.map((b, i) => {
        const name = local(b, "title", t.lang);
        return (
          <li key={b.id} className="flex items-center border-b border-border pr-1 last:border-0">
            <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left" onClick={() => onOpen(b)}>
              <Photo src={b.image || null} width={160} iconSize={20} className="h-12 w-20 shrink-0 rounded-sm" />
              <span className="min-w-0">
                <span className="t-small line-clamp-2">{name}</span>
                {b.titleEn === "" && <span className="t-caption block text-warning">{t("adm.prod.untranslated")}</span>}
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

function Editor({ draft, uploads, onChange }: { draft: Draft | null; uploads: boolean; onChange: (d: Draft | null) => void }) {
  const t = useT();
  const { data: shop } = useAdminProducts();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const d = draft ?? NEW;
  const run = async (action: Promise<boolean>) => {
    setBusy(true);
    const done = await action;
    setBusy(false);
    if (done) onChange(null);
  };
  const path = d.id === null ? "" : `/${encodeURIComponent(d.id)}`;
  const save = () => {
    const { id: _, link, ...rest } = d;
    void run(changeBanner(d.id === null ? "POST" : "PUT", path, { ...rest, link: link === "/ai" ? "/mia" : link }));
  };
  const remove = async () => {
    // One sheet at a time: this one closes while the question is on the screen.
    onChange(null);
    if ((await ask({ title: t("adm.ban.delete"), ok: t("adm.delete"), other: t("adm.no"), danger: true })) === "ok") await changeBanner("DELETE", path);
  };
  return (
    <BottomSheet
      open={draft !== null}
      onClose={() => onChange(null)}
      title={t(d.id === null ? "adm.ban.add" : "adm.ban.edit")}
      footer={
        <div className="flex flex-col gap-2">
          <Button block loading={busy} disabled={uploading || d.titleUk.trim() === "" || !linkReady(d.link)} onClick={save}>
            {t("adm.save")}
          </Button>
          {d.id !== null && (
            <Button block look="danger" disabled={busy} onClick={() => void remove()}>
              {t("adm.delete")}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <PhotoGrid wide hint={t("adm.ban.photo.hint")} images={d.image ? [d.image] : []} uploads={uploads} onBusy={setUploading} onChange={(next) => onChange({ ...d, image: next(d.image ? [d.image] : [])[0] ?? "" })} />
        <TextField label={t("adm.ban.title_uk")} required maxLength={60} value={d.titleUk} onChange={(titleUk) => onChange({ ...d, titleUk })} />
        <TextField label={t("adm.ban.title_en")} maxLength={60} value={d.titleEn} onChange={(titleEn) => onChange({ ...d, titleEn })} />
        <LinkPicker link={d.link} shop={shop} onChange={(link) => onChange({ ...d, link })} />
      </div>
    </BottomSheet>
  );
}
