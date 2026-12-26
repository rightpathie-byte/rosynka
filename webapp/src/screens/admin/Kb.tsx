// S-ADM-KB (A-05, F-A6): what Mia knows besides the catalog, and «Перевірити відповідь».
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { KB_SECTIONS, MAX_KB_TEXT, MAX_QUESTION, type KbSection } from "../../../../shared/constants";
import type { CardDto, KbArticleDto } from "../../../../shared/types";
import { ApiFailure } from "../../api/client";
import { deleteKb, saveKb, testKb, useKb } from "../../api/admin";
import { BottomBar } from "../../components/BottomBar";
import { BottomSheet } from "../../components/BottomSheet";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import { AreaField, BOX, Field, TextField } from "../../components/Field";
import { Message } from "../../components/Messages";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { SwitchRow } from "../../components/Switch";
import { ask } from "../../lib/dialog";
import { showError } from "../../lib/errors";
import { local } from "../../lib/format";
import { back, go } from "../../lib/nav";
import { createStore } from "../../lib/store";
import { haptic } from "../../lib/telegram";
import { toast } from "../../lib/toast";
import { useT } from "../../texts";

/** «Додати відповідь у базу знань»: the question becomes the title. */
export const kbDraft = createStore<{ title: string; answers: string } | null>(null);

export function AdminKb() {
  const t = useT();
  const kb = useKb();
  const [test, setTest] = useState(false);
  return (
    <Screen
      title={t("adm.kb")}
      aside={
        <Button small aria-label={t("adm.kb.add")} onClick={() => go("/admin/kb/new")}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </Button>
      }
    >
      <p className="t-small mb-4 text-text-2">{t("adm.kb.hint")}</p>
      <Button block look="soft" className="mb-5" onClick={() => setTest(true)}>
        {t("adm.kb.test")}
      </Button>
      <Load query={kb} skeleton={<RowsSkeleton n={6} className="h-16" />}>
        {(list) =>
          list.length === 0 ? (
            <Empty title={t("adm.empty")} />
          ) : (
            <div className="flex flex-col gap-5">
              {KB_SECTIONS.filter((s) => list.some((a) => a.section === s)).map((s) => (
                <section key={s}>
                  <h2 className="t-strong mb-2">{t(`adm.kb.section.${s}`)}</h2>
                  <ul className="overflow-hidden rounded-lg bg-surface">
                    {list
                      .filter((a) => a.section === s)
                      .map((a) => (
                        <li key={a.id} className="border-b border-border last:border-0">
                          <button type="button" className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left ${a.visible ? "" : "opacity-60"}`} onClick={() => go(`/admin/kb/${a.id}`)}>
                            <span className="t-body">{local(a, "title", t.lang)}</span>
                            <span className="t-caption line-clamp-1 text-text-2">{a.visible ? local(a, "body", t.lang) : t("adm.kb.hidden")}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
          )
        }
      </Load>
      <TestSheet open={test} onClose={() => setTest(false)} draft={null} />
    </Screen>
  );
}

export function AdminKbArticle({ id }: { id: string | null }) {
  const t = useT();
  const kb = useKb();
  const article = kb.data?.find((a) => a.id === id);
  const ready = kb.data && (id === null || article) ? { article: article ?? null } : undefined;
  return (
    <Screen title={t(id === null ? "adm.kb.add" : "adm.kb.edit")}>
      <Load query={{ data: ready, error: kb.data ? new ApiFailure("NOT_FOUND") : kb.error, isError: kb.isError || kb.isSuccess, refetch: kb.refetch }} skeleton={<RowsSkeleton className="h-40" />}>
        {(d) => <Form article={d.article} />}
      </Load>
    </Screen>
  );
}

function Form({ article }: { article: KbArticleDto | null }) {
  const t = useT();
  const [from] = useState(() => (article ? null : kbDraft.get()));
  useEffect(() => kbDraft.set(null), []);
  // The first answer of the server: a refresh in the background must not wipe out what is being typed.
  const [f, setForm] = useState(() => ({
    section: article?.section ?? ("about" as KbSection),
    titleUk: article?.titleUk ?? from?.title ?? "",
    titleEn: article?.titleEn ?? "",
    bodyUk: article?.bodyUk ?? "",
    bodyEn: article?.bodyEn ?? "",
    visible: article?.visible ?? true,
  }));
  const [version] = useState(article?.version);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState(false);
  const set = (patch: Partial<typeof f>) => setForm((now) => ({ ...now, ...patch }));
  const empty = (s: string) => (checked && !s.trim() ? t("adm.kb.bad") : null);
  const complete = !!f.titleUk.trim() && !!f.bodyUk.trim();

  const save = async () => {
    setChecked(true);
    if (!complete) return haptic.error();
    setBusy(true);
    try {
      await saveKb(article?.id ?? null, { ...f, version, answers: from?.answers });
      haptic.success();
      toast(t("adm.kb.saved"), "success");
      back();
    } catch (e) {
      setBusy(false);
      showError(e);
    }
  };
  const remove = async () => {
    if (!article || (await ask({ title: t("adm.delete.kb", { title: local(article, "title", t.lang) }), ok: t("adm.delete"), other: t("adm.no"), danger: true })) !== "ok") return;
    setBusy(true);
    try {
      await deleteKb(article.id);
      back();
    } catch (e) {
      setBusy(false);
      showError(e);
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <Field label={t("adm.kb.section")} required>
          {(a) => (
            <select {...a} className={`${BOX} h-12 border-border`} value={f.section} onChange={(e) => set({ section: e.target.value as KbSection })}>
              {KB_SECTIONS.map((s) => (
                <option key={s} value={s}>
                  {t(`adm.kb.section.${s}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
        <TextField label={t("adm.kb.title.uk")} required maxLength={120} value={f.titleUk} error={empty(f.titleUk)} onChange={(titleUk) => set({ titleUk })} />
        <AreaField label={t("adm.kb.body.uk")} required rows={6} maxLength={MAX_KB_TEXT} value={f.bodyUk} error={empty(f.bodyUk)} hint={t("adm.kb.hint")} onChange={(bodyUk) => set({ bodyUk })} />
      </Card>
      <Card>
        <TextField label={t("adm.kb.title.en")} maxLength={120} value={f.titleEn} onChange={(titleEn) => set({ titleEn })} />
        <AreaField label={t("adm.kb.body.en")} rows={5} maxLength={MAX_KB_TEXT} value={f.bodyEn} hint={t("adm.kb.en_hint")} onChange={(bodyEn) => set({ bodyEn })} />
      </Card>
      <Card>
        <SwitchRow on={f.visible} onChange={(visible) => set({ visible })}>
          {t("adm.kb.visible")}
        </SwitchRow>
      </Card>
      <Button block look="soft" disabled={!complete} onClick={() => setTest(true)}>
        {t("adm.kb.test")}
      </Button>
      {article && (
        <Button block look="danger" disabled={busy} onClick={() => void remove()}>
          {t("adm.delete")}
        </Button>
      )}
      <TestSheet open={test} onClose={() => setTest(false)} draft={complete ? { ...f, id: article?.id ?? null } : null} question={from?.title} />
      <BottomBar inPage main={{ text: t("adm.save"), progress: busy, onClick: () => void save() }} />
    </div>
  );
}

function TestSheet({ open, onClose, draft, question: first = "" }: { open: boolean; onClose: () => void; draft: Parameters<typeof testKb>[1]; question?: string }) {
  const t = useT();
  const [question, setQuestion] = useState(first);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ text: string; products: CardDto[] } | null>(null);
  const run = async () => {
    setBusy(true);
    setAnswer(null);
    try {
      setAnswer(await testKb(question.trim(), draft));
    } catch (e) {
      showError(e);
    }
    setBusy(false);
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={t("adm.kb.test")}>
      <div className="flex flex-col gap-4 pb-4">
        <AreaField label={t("adm.kb.test.question")} required rows={2} maxLength={MAX_QUESTION} value={question} onChange={setQuestion} />
        <Button block loading={busy} disabled={question.trim().length < 2} onClick={() => void run()}>
          {t("adm.kb.test.ask")}
        </Button>
        {answer && (
          <div className="flex flex-col items-start gap-3 rounded-lg bg-bg p-3" aria-live="polite">
            <p className="t-small text-text-2">{t("adm.kb.test.answer")}</p>
            <Message message={{ id: "test", role: "assistant", text: answer.text, picks: answer.products.map((p) => ({ productId: p.id, variantId: p.variants[0]?.id ?? "" })), at: 0 }} products={answer.products} side="buyer" shop={false} />
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
