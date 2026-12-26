// S-ADM-BROADCAST (F-A8): whom → what → a look before sending. And the reports of the earlier ones.
import { useState } from "react";
import { AUDIENCES, MAX_BROADCAST_TEXT } from "../../../../shared/constants";
import type { BroadcastForm, BroadcastsDto } from "../../../../shared/types";
import { sendBroadcast, testBroadcast, useAdminProducts, useBroadcasts } from "../../api/admin";
import { BottomBar } from "../../components/BottomBar";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { AreaField, TextField } from "../../components/Field";
import { LinkPicker, linkReady } from "../../components/LinkPicker";
import { Photo } from "../../components/Photo";
import { PhotoGrid } from "../../components/PhotoGrid";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { SwitchRow } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { showError } from "../../lib/errors";
import { dateTime } from "../../lib/format";
import { go, replace } from "../../lib/nav";
import { createStore } from "../../lib/store";
import { haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT } from "../../texts";

const EMPTY: BroadcastForm = { audience: "all", textUk: "", textEn: "", image: null, button: null };
/** Outside the screen: a look at the catalog does not lose the text. */
const draft = createStore({ step: 0, form: EMPTY });

export function AdminBroadcasts() {
  const t = useT();
  const news = useBroadcasts();
  return (
    <Screen title={t("adm.news")}>
      <Load query={news} skeleton={<RowsSkeleton n={3} className="h-24" />}>
        {({ broadcasts, nextAt, demo }) => (
          <div className="flex flex-col gap-4">
            {demo && <p className="t-small rounded-lg bg-accent-soft p-4 text-on-accent-soft">{t("adm.news.demo")}</p>}
            {nextAt === null ? (
              <Button block onClick={() => go("/admin/broadcasts/new")}>
                {t("adm.news.new")}
              </Button>
            ) : (
              <p className="t-small text-text-2">{t("adm.news.soon", { datetime: dateTime(nextAt, t.lang) })}</p>
            )}
            {broadcasts.length === 0 ? (
              <Empty title={t("adm.empty")} />
            ) : (
              <ul className="overflow-hidden rounded-lg bg-surface">
                {broadcasts.map((b) => (
                  <li key={b.id} className="flex flex-col gap-1 border-b border-border px-4 py-3 last:border-0">
                    <span className="t-body line-clamp-2">{b.textUk}</span>
                    <span className="t-caption text-text-2">
                      {dateTime(b.createdAt, t.lang)} · {t(`adm.news.${b.audience}`)}
                    </span>
                    <span className="t-small">
                      {b.status === "sending"
                        ? t("adm.news.sending", { n: b.sent, total: b.total })
                        : [t("adm.news.sent", { n: b.sent }), b.failed > 0 && t("adm.news.failed", { m: b.failed }), t("adm.news.clicks", { k: b.clicks })].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Load>
    </Screen>
  );
}

export function AdminBroadcast() {
  const t = useT();
  const news = useBroadcasts();
  const { step } = draft.use();
  // «Back» goes through the steps first.
  const leave = async () => {
    if (step === 0) return true;
    draft.set((d) => ({ ...d, step: d.step - 1 }));
    return false;
  };
  return (
    <Screen title={t("adm.news.new")} leave={leave}>
      <Load query={news} skeleton={<RowsSkeleton className="h-40" />}>
        {(d) => (
          <div className="flex flex-col gap-4">
            <div role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label={t("adm.news.step", { n: step + 1 })}>
              <p className="t-caption mb-2 text-text-2">{t("adm.news.step", { n: step + 1 })}</p>
              <div className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-accent" : "bg-border"}`} />
                ))}
              </div>
            </div>
            {step === 0 ? <Whom {...d} /> : step === 1 ? <What uploads={d.uploads} /> : <Look {...d} />}
          </div>
        )}
      </Load>
    </Screen>
  );
}

const next = () => {
  haptic.light();
  window.scrollTo(0, 0);
  draft.set((d) => ({ ...d, step: d.step + 1 }));
};
const set = (patch: Partial<BroadcastForm>) => draft.set((d) => ({ ...d, form: { ...d.form, ...patch } }));

function Whom({ people, demo, nextAt }: BroadcastsDto) {
  const t = useT();
  const { form } = draft.use();
  const n = people[form.audience];
  return (
    <>
      <div role="radiogroup" aria-label={t("adm.news.to")} className="overflow-hidden rounded-lg bg-surface">
        {AUDIENCES.map((a) => {
          const on = form.audience === a;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={on}
              className="flex min-h-14 w-full items-center gap-3 border-b border-border px-4 text-left last:border-0"
              onClick={() => {
                haptic.select();
                set({ audience: a });
              }}
            >
              <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-accent" : "border-border"}`}>{on && <span className="size-2.5 rounded-full bg-accent" />}</span>
              <span className="t-body flex-1">{t(`adm.news.${a}`)}</span>
              <span className="t-small text-text-2">{t.plural("adm.news.people", people[a])}</span>
            </button>
          );
        })}
      </div>
      <p className="t-small text-text-2">{t(demo ? "adm.news.demo" : n === 0 ? "adm.news.nobody" : "adm.news.consent")}</p>
      {nextAt !== null && <p className="t-small text-warning">{t("adm.news.soon", { datetime: dateTime(nextAt, t.lang) })}</p>}
      <BottomBar inPage main={{ text: t("adm.news.next"), disabled: n === 0 || nextAt !== null, onClick: next }} />
    </>
  );
}

function What({ uploads }: { uploads: boolean }) {
  const t = useT();
  const { form: f } = draft.use();
  const { data: shop } = useAdminProducts();
  const [uploading, setUploading] = useState(false);
  const { button } = f;
  const ready = f.textUk.trim() !== "" && (!button || (button.labelUk.trim() !== "" && linkReady(button.to)));
  const patch = (p: Partial<NonNullable<typeof button>>) => button && set({ button: { ...button, ...p } });
  return (
    <>
      <Card>
        <AreaField label={t("adm.news.text_uk")} required rows={5} maxLength={MAX_BROADCAST_TEXT} value={f.textUk} onChange={(textUk) => set({ textUk })} />
        <AreaField label={t("adm.news.text_en")} rows={5} hint={t("adm.news.text_en.hint")} maxLength={MAX_BROADCAST_TEXT} value={f.textEn} onChange={(textEn) => set({ textEn })} />
      </Card>
      <Card title={t("adm.news.photo")}>
        <PhotoGrid wide hint={t("adm.ban.photo.hint")} images={f.image ? [f.image] : []} uploads={uploads} onBusy={setUploading} onChange={(change) => draft.set((d) => ({ ...d, form: { ...d.form, image: change(d.form.image ? [d.form.image] : [])[0] ?? null } }))} />
      </Card>
      <Card title={t("adm.news.button")}>
        <SwitchRow on={button !== null} onChange={(on) => set({ button: on ? { to: "/", labelUk: "", labelEn: "" } : null })}>
          {t("adm.news.button.on")}
        </SwitchRow>
        {button && (
          <>
            <TextField label={t("adm.news.label_uk")} required maxLength={40} value={button.labelUk} onChange={(labelUk) => patch({ labelUk })} />
            <TextField label={t("adm.news.label_en")} maxLength={40} value={button.labelEn} onChange={(labelEn) => patch({ labelEn })} />
            <LinkPicker link={button.to} shop={shop} onChange={(to) => patch({ to })} />
          </>
        )}
      </Card>
      <BottomBar inPage main={{ text: t("adm.news.next"), disabled: !ready || uploading, onClick: next }} />
    </>
  );
}

function Look({ people, demo }: BroadcastsDto) {
  const t = useT();
  const { form: f } = draft.use();
  const [busy, setBusy] = useState(false);
  const n = people[f.audience];
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  };
  const test = () =>
    run(async () => {
      const sent = await testBroadcast(f);
      toast(t(sent ? "adm.news.test.ok" : "adm.news.test.no"), sent ? "success" : "error");
    });
  const send = async () => {
    if ((await ask({ title: t.plural("adm.news.sure", n), lines: [t("adm.news.sure.text")], ok: t("adm.news.yes"), other: t("adm.no") })) !== "ok") return;
    await run(async () => {
      await sendBroadcast(f);
      haptic.success();
      toast(t("adm.news.started"), "success");
      draft.set({ step: 0, form: EMPTY });
      replace("/admin/broadcasts");
    });
  };
  return (
    <>
      <h2 className="t-h3">{t("adm.news.check")}</h2>
      {(["Uk", "En"] as const).map(
        (l) =>
          (l === "Uk" || f.textEn.trim() !== "") && (
            <div key={l} lang={l.toLowerCase()} className="max-w-[320px]">
              <div className="overflow-hidden rounded-xl rounded-bl-sm bg-surface">
                {f.image && <Photo src={f.image} width={800} className="aspect-[2/1]" />}
                <p className="t-body px-4 py-3 break-words whitespace-pre-line">{f[`text${l}`].trim()}</p>
              </div>
              {f.button && <p className="t-small mt-1 rounded-md bg-surface-2 py-2.5 text-center">{(f.button[`label${l}`] || f.button.labelUk).trim()}</p>}
              <p className="t-small mt-1 rounded-md bg-surface-2 py-2.5 text-center">{t("adm.news.unsub")}</p>
            </div>
          ),
      )}
      {demo && <p className="t-small text-text-2">{t("adm.news.demo")}</p>}
      <BottomBar inPage main={{ text: t.plural("adm.news.send", n), progress: busy, onClick: () => void send() }} second={{ text: t("adm.news.test"), disabled: busy, onClick: () => void test() }} />
    </>
  );
}
