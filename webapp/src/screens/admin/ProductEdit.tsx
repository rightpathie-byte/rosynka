// S-ADM-PRODUCT-EDIT (F-A3): one form for a new product and for an old one.
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BADGES, CONCERNS, inMask, MAX_STOCK, SKIN_TYPES, toMask, UNITS, type Lang } from "../../../../shared/constants";
import { saveProduct, useAdminProduct, useAdminProducts } from "../../api/admin";
import { queryClient } from "../../api/queries";
import { BottomBar } from "../../components/BottomBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { Chip } from "../../components/Chip";
import { AreaField, TextField } from "../../components/Field";
import { PhotoGrid } from "../../components/PhotoGrid";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { Segment, SwitchRow } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { codeOf, showError } from "../../lib/errors";
import { local } from "../../lib/format";
import { nativeReveal, typing } from "../../lib/keyboard";
import { moneyChars } from "../../lib/money";
import { back, go } from "../../lib/nav";
import { check, emptyForm, newIngredient, newVariant, TEXT_FIELDS, TEXT_MAX, toForm, toSave, untranslated, type ProductForm, type VariantError, type VariantForm } from "../../lib/productForm";
import { confirmClosing, haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT } from "../../texts";

const MAX_VARIANTS = 12;
const MAX_INGREDIENTS = 15;

export function AdminProductEdit({ id }: { id: string | null }) {
  const t = useT();
  const list = useAdminProducts();
  const product = useAdminProduct(id);
  const dirty = useRef(false);
  const leave = async () => !dirty.current || (await ask({ title: t("adm.leave"), lines: [t("adm.leave.text")], ok: t("adm.leave.yes"), other: t("adm.leave.no"), danger: true })) === "ok";
  const ready = list.data && (id === null || product.data) ? { list: list.data, product: product.data ?? null } : undefined;
  return (
    <Screen title={t(id === null ? "adm.prod.new" : "adm.prod.edit")} leave={leave}>
      <Load
        query={{ data: ready, error: product.error ?? list.error, isError: product.isError || list.isError, refetch: () => (product.isError ? product.refetch() : list.refetch()) }}
        skeleton={<RowsSkeleton className="h-52" />}
      >
        {({ list: { categories, uploads }, product: p }) =>
          categories.length === 0 ? (
            <Empty title={t("adm.prod.err.none")}>
              <Button small onClick={() => go("/admin/categories")}>
                {t("adm.cat")}
              </Button>
            </Empty>
          ) : (
            // The number changes only when the owner asked for the fresh data.
            <Form key={product.dataUpdatedAt} id={id} start={() => (p ? toForm(p) : emptyForm(categories[0]!.id))} categories={categories} uploads={uploads} dirty={dirty} reload={() => product.refetch()} />
          )
        }
      </Load>
    </Screen>
  );
}

interface FormProps {
  id: string | null;
  start: () => ProductForm;
  categories: { id: string; nameUk: string; nameEn: string }[];
  uploads: boolean;
  dirty: React.RefObject<boolean>;
  reload: () => Promise<unknown>;
}

function Form({ id, start, categories, uploads, dirty, reload }: FormProps) {
  const t = useT();
  const [f, setForm] = useState(start);
  const [lang, setLang] = useState<Lang>("uk");
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const errors = check(f);
  const L = lang === "uk" ? "Uk" : "En";

  const change = (next: (now: ProductForm) => ProductForm) => {
    if (!dirty.current) confirmClosing(true);
    dirty.current = true;
    setForm(next);
  };
  const set = (patch: Partial<ProductForm>) => change((now) => ({ ...now, ...patch }));
  useEffect(
    () => () => {
      confirmClosing(false);
      dirty.current = false;
    },
    [dirty],
  );
  const setVariant = (key: string, patch: Partial<VariantForm>) => change((now) => ({ ...now, variants: now.variants.map((v) => (v.key === key ? { ...v, ...patch } : v)) }));

  const save = async () => {
    setTried(true);
    if (errors.any) {
      haptic.error();
      if (errors.name) setLang("uk");
      requestAnimationFrame(() => {
        const first = root.current?.querySelector("[data-invalid]");
        first?.querySelector("input")?.focus({ preventScroll: !nativeReveal });
        if (!typing.get()) first?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    setSaving(true);
    try {
      await saveProduct(id, toSave(f));
      dirty.current = false;
      haptic.success();
      toast(t("adm.saved"), "success");
      back();
    } catch (e) {
      setSaving(false);
      if (codeOf(e) !== "VERSION_CONFLICT") return showError(e);
      haptic.warning();
      const answer = await ask({ title: t("adm.stale"), lines: [t("adm.stale.text")], ok: t("adm.stale.fresh"), other: t("adm.stale.stay") });
      if (answer !== "ok") return;
      dirty.current = false;
      await Promise.all([reload(), queryClient.invalidateQueries({ queryKey: ["admin", "products"] })]);
    }
  };

  const texts = f as unknown as Record<string, string>;
  return (
    <div ref={root} className="flex flex-col gap-4">
      <Card title={t("adm.prod.photos")}>
        <PhotoGrid images={f.images} uploads={uploads} onBusy={setUploading} onChange={(next) => change((now) => ({ ...now, images: next(now.images) }))} />
      </Card>

      <Card title={t("adm.prod.texts")} note={untranslated(f) ? <span className="text-warning">{t("adm.prod.untranslated")}</span> : undefined}>
        <Segment
          block
          label={t("adm.prod.lang")}
          value={lang}
          options={[
            { value: "uk", text: "UA" },
            { value: "en", text: "EN" },
          ]}
          onChange={setLang}
        />
        {TEXT_FIELDS.map((k) => {
          const props = {
            label: t(`adm.prod.${k}`),
            required: true,
            note: k === "name" && lang === "uk" ? undefined : " ",
            lang,
            value: texts[`${k}${L}`]!,
            maxLength: TEXT_MAX[k],
            // The Ukrainian text is what an empty English one shows to buyers.
            placeholder: lang === "en" ? texts[`${k}Uk`]!.slice(0, 80) : undefined,
            onChange: (v: string) => set({ [`${k}${L}`]: v }),
          };
          return k === "name" ? <TextField key={k} {...props} error={tried && errors.name && lang === "uk" ? t("adm.prod.err.name") : null} /> : <AreaField key={k} {...props} rows={k === "short" ? 2 : 4} />;
        })}
      </Card>

      <Card title={t("adm.prod.variants")}>
        {f.variants.map((v, i) => (
          <Variant
            key={v.key}
            v={v}
            n={i + 1}
            errors={tried ? (errors.variants[v.key] ?? []) : []}
            onChange={(patch) => setVariant(v.key, patch)}
            onRemove={
              f.variants.length > 1
                ? () => {
                    if (v.reserved > 0) return toast(t("adm.prod.err.variant"), "error");
                    change((now) => ({ ...now, variants: now.variants.filter((x) => x.key !== v.key) }));
                  }
                : null
            }
          />
        ))}
        {f.variants.length < MAX_VARIANTS && <More onClick={() => change((now) => ({ ...now, variants: [...now.variants, newVariant(now.variants.at(-1))] }))}>{t("adm.prod.variant.add")}</More>}
      </Card>

      <Card title={t("adm.prod.props")}>
        <Choice title={t("adm.prod.category")}>
          {categories.map((c) => (
            <Chip key={c.id} surface="bg-surface-2" on={f.categoryId === c.id} onClick={() => set({ categoryId: c.id })}>
              {local(c, "name", t.lang) || c.nameUk}
            </Chip>
          ))}
        </Choice>
        <Mask title={t("adm.prod.skin")} list={SKIN_TYPES} mask={f.skinTypes} name={(k) => t(`skin.${k}`)} onChange={(skinTypes) => set({ skinTypes })} />
        <Mask title={t("adm.prod.concerns")} list={CONCERNS} mask={f.concerns} name={(k) => t(`concern.${k}`)} onChange={(concerns) => set({ concerns })} />
        <Mask title={t("adm.prod.badges")} list={BADGES} mask={f.badges} name={(k) => t(`badge.${k}`)} onChange={(badges) => set({ badges })} />
        <SwitchRow on={f.visible} onChange={(visible) => set({ visible })}>
          {t("adm.prod.visible")}
        </SwitchRow>
      </Card>

      <Card title={t("adm.prod.ingredients")} note={lang.toUpperCase().replace("UK", "UA")}>
        {f.ingredients.map((ing) => {
          const patch = (p: Partial<typeof ing>) => change((now) => ({ ...now, ingredients: now.ingredients.map((x) => (x.key === ing.key ? { ...x, ...p } : x)) }));
          const uk = lang === "uk";
          return (
            <div key={ing.key} className="flex flex-col gap-3 border-b border-border pb-4 last:border-0 last:pb-0">
              <TextField
                label={t("adm.prod.ing.name")}
                note={<Remove label={t("a11y.remove", { name: ing.name })} onClick={() => change((now) => ({ ...now, ingredients: now.ingredients.filter((x) => x.key !== ing.key) }))} />}
                maxLength={80}
                value={uk ? ing.name : ing.name_en}
                placeholder={uk ? undefined : ing.name}
                onChange={(v) => patch(uk ? { name: v } : { name_en: v })}
              />
              <TextField label={t("adm.prod.ing.role")} note=" " maxLength={160} value={uk ? ing.role_uk : ing.role_en} placeholder={uk ? undefined : ing.role_uk} onChange={(v) => patch(uk ? { role_uk: v } : { role_en: v })} />
            </div>
          );
        })}
        {f.ingredients.length < MAX_INGREDIENTS && <More onClick={() => change((now) => ({ ...now, ingredients: [...now.ingredients, newIngredient()] }))}>{t("adm.prod.ing.add")}</More>}
      </Card>
      <BottomBar inPage main={{ text: t("adm.save"), progress: saving, disabled: uploading, onClick: () => void save() }} />
    </div>
  );
}

const More = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" className="t-strong -my-1 flex items-center gap-1.5 self-start py-2 text-accent" onClick={onClick}>
    <Plus size={18} strokeWidth={2} aria-hidden="true" />
    {children}
  </button>
);

const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" aria-label={label} className="-my-2.5 -mr-2 flex size-10 items-center justify-center text-text-2" onClick={onClick}>
    <Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />
  </button>
);

function Choice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <p className="t-small mb-2">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Mask<K extends string>({ title, list, mask, name, onChange }: { title: string; list: readonly K[]; mask: number; name: (k: K) => string; onChange: (mask: number) => void }) {
  return (
    <Choice title={title}>
      {list.map((k) => (
        <Chip key={k} surface="bg-surface-2" on={inMask(list, mask, k)} onClick={() => onChange(mask ^ toMask(list, [k]))}>
          {name(k)}
        </Chip>
      ))}
    </Choice>
  );
}

function Variant({ v, n, errors, onChange, onRemove }: { v: VariantForm; n: number; errors: VariantError[]; onChange: (patch: Partial<VariantForm>) => void; onRemove: (() => void) | null }) {
  const t = useT();
  const whole = (typed: string, max: number) => typed.replace(/\D/g, "").slice(0, String(max).length);
  const wrong = (...list: Exclude<VariantError, "stock">[]) => {
    const e = list.find((x) => errors.includes(x));
    return e ? t(`adm.prod.err.${e}`) : null;
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-b border-border pb-4 last-of-type:border-0 last-of-type:pb-0">
      <div className="flex min-h-10 items-center justify-between">
        <legend className="t-strong float-left">{t("adm.prod.variant", { n })}</legend>
        {onRemove && <Remove label={`${t("adm.prod.variant.remove")} ${n}`} onClick={onRemove} />}
      </div>
      <div className="grid grid-cols-2 items-start gap-3">
        <TextField label={t("adm.prod.amount")} note=" " inputMode="numeric" value={v.amount} error={wrong("amount")} onChange={(x) => onChange({ amount: whole(x, 100_000) })} />
        <div>
          <p className="t-small mb-1.5">{t("adm.prod.unit")}</p>
          <Segment block label={t("adm.prod.unit")} value={v.unit} options={UNITS.map((u) => ({ value: u, text: t(`adm.prod.unit.${u}`) }))} onChange={(unit) => onChange({ unit })} />
        </div>
        <TextField label={t("adm.prod.price")} note=" " inputMode="decimal" value={v.price} error={wrong("price", "priceMax")} onChange={(x) => onChange({ price: moneyChars(x) })} />
        <TextField label={t("adm.prod.old")} note=" " inputMode="decimal" value={v.oldPrice} error={errors.includes("oldPriceMax") ? wrong("oldPriceMax") : errors.includes("oldPrice") ? `${wrong("oldPrice")}. ${t("adm.prod.old.hint")}` : null} onChange={(x) => onChange({ oldPrice: moneyChars(x) })} />
        <TextField
          label={t("adm.prod.left")}
          note=" "
          inputMode="numeric"
          value={v.stock}
          error={errors.includes("stock") ? t("adm.stock.reserve", { n: v.reserved }) : null}
          hint={v.reserved > 0 ? t("adm.stock.reserved", { n: v.reserved }) : undefined}
          onChange={(x) => onChange({ stock: whole(x, MAX_STOCK) })}
        />
      </div>
    </fieldset>
  );
}
