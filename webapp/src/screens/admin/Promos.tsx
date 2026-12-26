// S-ADM-PROMOS and its form (F-A5).
import { Plus } from "lucide-react";
import { useState } from "react";
import type { AdminPromoDto } from "../../../../shared/types";
import { ApiFailure } from "../../api/client";
import { deletePromo, savePromo, useAdminProducts, usePromos } from "../../api/admin";
import { BottomBar } from "../../components/BottomBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { BOX, Field, TextField } from "../../components/Field";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { Segment, SwitchRow } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { showError } from "../../lib/errors";
import { day, local, price } from "../../lib/format";
import { moneyChars, parseMoney, showMoney } from "../../lib/money";
import { back, go } from "../../lib/nav";
import { haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT, type TextKey } from "../../texts";

export function AdminPromos() {
  const t = useT();
  const promos = usePromos();
  return (
    <Screen
      title={t("adm.promo")}
      aside={
        <Button small aria-label={t("adm.promo.add")} onClick={() => go("/admin/promos/new")}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </Button>
      }
    >
      <Load query={promos} skeleton={<RowsSkeleton n={4} className="h-20" />}>
        {(list) =>
          list.length === 0 ? (
            <Empty title={t("adm.empty")} />
          ) : (
            <ul className="overflow-hidden rounded-lg bg-surface">
              {list.map((p) => {
                const state = p.expired ? t("adm.promo.over") : p.active ? null : t("adm.promo.off");
                return (
                  <li key={p.id} className="border-b border-border last:border-0">
                    <button type="button" className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left ${state ? "opacity-60" : ""}`} onClick={() => go(`/admin/promos/${p.id}`)}>
                      <span className="flex w-full items-baseline justify-between gap-3">
                        <span className="t-strong break-all">{p.code}</span>
                        <span className="t-strong shrink-0">{p.type === "percent" ? `−${p.value}%` : `−${price(p.value, t.lang)}`}</span>
                      </span>
                      <span className="t-caption text-text-2">
                        {[state, p.minTotal && t("adm.promo.from", { sum: price(p.minTotal, t.lang) }), p.validUntil && t("adm.promo.till", { date: day(p.validUntil, t.lang) })].filter(Boolean).join(" · ")}
                      </span>
                      <span className="t-caption text-text-2">{p.used > 0 ? t("adm.promo.used", { n: p.used, sum: price(p.ordersTotal, t.lang) }) : t("adm.promo.unused")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        }
      </Load>
    </Screen>
  );
}

export function AdminPromo({ id }: { id: string | null }) {
  const t = useT();
  const promos = usePromos();
  const promo = promos.data?.find((p) => p.id === id);
  const ready = promos.data && (id === null || promo) ? { promo: promo ?? null } : undefined;
  return (
    <Screen title={t(id === null ? "adm.promo.add" : "adm.promo.edit")}>
      <Load query={{ data: ready, error: promos.data ? new ApiFailure("NOT_FOUND") : promos.error, isError: promos.isError || promos.isSuccess, refetch: promos.refetch }} skeleton={<RowsSkeleton className="h-40" />}>
        {(d) => <Form promo={d.promo} />}
      </Load>
    </Screen>
  );
}

type Wrong = Partial<Record<"code" | "value" | "min" | "until" | "limit", TextKey>>;

function Form({ promo }: { promo: AdminPromoDto | null }) {
  const t = useT();
  const { data: shop } = useAdminProducts();
  const [f, setForm] = useState(() => ({
    code: promo?.code ?? "",
    type: promo?.type ?? ("percent" as const),
    value: promo ? (promo.type === "percent" ? String(promo.value) : showMoney(promo.value)) : "",
    min: promo?.minTotal ? showMoney(promo.minTotal) : "",
    categoryId: promo?.categoryId ?? "",
    until: promo?.validUntil ?? "",
    limit: promo?.maxUses ? String(promo.maxUses) : "",
    once: promo?.oncePerCustomer ?? false,
    active: promo?.active ?? true,
  }));
  const [wrong, setWrong] = useState<Wrong>({});
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => {
    setWrong({});
    setForm((now) => ({ ...now, ...patch }));
  };

  const save = async () => {
    const value = f.type === "percent" ? Number(f.value) : (parseMoney(f.value) ?? 0);
    const min = f.min === "" ? null : parseMoney(f.min);
    const bad: Wrong = {
      ...(/^[\p{L}\d_-]{2,20}$/u.test(f.code.replace(/\s+/g, "")) ? {} : { code: "adm.promo.bad.code" as const }),
      ...(f.type === "percent" ? (value >= 1 && value <= 90 ? {} : { value: "adm.promo.bad.percent" as const }) : value > 0 ? {} : { value: "adm.set.bad.number" as const }),
      ...(f.min !== "" && !min ? { min: "adm.set.bad.number" as const } : {}),
      ...(f.limit !== "" && Number(f.limit) < 1 ? { limit: "adm.set.bad.number" as const } : {}),
    };
    if (Object.keys(bad).length > 0) {
      haptic.error();
      return setWrong(bad);
    }
    setBusy(true);
    try {
      await savePromo(promo?.id ?? null, { code: f.code, type: f.type, value, minTotal: min, categoryId: f.categoryId || null, validUntil: f.until || null, maxUses: f.limit === "" ? null : Number(f.limit), oncePerCustomer: f.once, active: f.active });
      haptic.success();
      toast(t("adm.saved"), "success");
      back();
    } catch (e) {
      setBusy(false);
      const fields = e instanceof ApiFailure && Array.isArray(e.details.fields) ? (e.details.fields as string[]) : [];
      if (fields.includes("code")) setWrong({ code: "adm.promo.bad.taken" });
      else if (fields.includes("validUntil")) setWrong({ until: "adm.promo.bad.date" });
      else return showError(e);
      haptic.error();
    }
  };

  const remove = async () => {
    if (!promo) return;
    if (promo.used > 0) return toast(t("adm.promo.bad.used"), "error");
    if ((await ask({ title: t("adm.delete.promo", { code: promo.code }), ok: t("adm.delete"), other: t("adm.no"), danger: true })) !== "ok") return;
    setBusy(true);
    try {
      await deletePromo(promo.id);
      back();
    } catch (e) {
      setBusy(false);
      showError(e);
    }
  };

  const says = (key: keyof Wrong) => wrong[key] && t(wrong[key]);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <TextField label={t("adm.promo.code")} required autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={24} value={f.code} error={says("code")} onChange={(code) => set({ code: code.toUpperCase() })} />
        <Segment block label={t("adm.promo.type")} value={f.type} options={(["percent", "amount"] as const).map((v) => ({ value: v, text: t(`adm.promo.${v}`) }))} onChange={(type) => set({ type, value: "" })} />
        <TextField
          label={t(`adm.promo.value.${f.type}`)}
          required
          inputMode={f.type === "percent" ? "numeric" : "decimal"}
          value={f.value}
          error={says("value")}
          onChange={(v) => set({ value: f.type === "percent" ? v.replace(/\D/g, "").slice(0, 2) : moneyChars(v) })}
        />
      </Card>
      <Card>
        <TextField label={t("adm.promo.min")} inputMode="decimal" value={f.min} error={says("min")} onChange={(v) => set({ min: moneyChars(v) })} />
        <Field label={t("adm.promo.category")}>
          {(a) => (
            <select {...a} className={`${BOX} h-12 border-border`} value={f.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
              <option value="">{t("adm.promo.category.any")}</option>
              {shop?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {local(c, "name", t.lang)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <TextField label={t("adm.promo.until")} type="date" value={f.until} error={says("until")} onChange={(until) => set({ until })} />
        <TextField label={t("adm.promo.limit")} inputMode="numeric" value={f.limit} error={says("limit")} onChange={(v) => set({ limit: v.replace(/\D/g, "").slice(0, 6) })} />
        <SwitchRow on={f.once} onChange={(once) => set({ once })}>
          {t("adm.promo.once")}
        </SwitchRow>
        <SwitchRow on={f.active} onChange={(active) => set({ active })}>
          {t("adm.promo.active")}
        </SwitchRow>
      </Card>
      {promo && (
        <Button block look="danger" disabled={busy} onClick={() => void remove()}>
          {t("adm.delete")}
        </Button>
      )}
      <BottomBar inPage main={{ text: t("adm.save"), progress: busy, onClick: () => void save() }} />
    </div>
  );
}
