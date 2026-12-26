// «Мія» of the admin part (A-06, F-A7): chats that wait for a person, all chats, questions Mia did not know.
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { AdminDialogDto, MiaMessageDto } from "../../../../shared/types";
import { releaseDialog, replyTo, useDialog, useDialogs, useUnknown, type DialogTab } from "../../api/admin";
import { useMe } from "../../api/queries";
import { Button } from "../../components/Button";
import { Chip, ChipLine } from "../../components/Chip";
import { Composer } from "../../components/Composer";
import { Message } from "../../components/Messages";
import { Screen } from "../../components/Screen";
import { Empty, Load, RowsSkeleton } from "../../components/States";
import { useChatScroll } from "../../lib/chatScroll";
import { dateTime } from "../../lib/format";
import { getDirection, go } from "../../lib/nav";
import { createStore } from "../../lib/store";
import { openTelegramLink } from "../../lib/telegram";
import { useT } from "../../texts";
import { kbDraft } from "./Kb";

type Tab = DialogTab | "unknown";
/** Back from a chat to the same tab. */
const tabStore = createStore<Tab>("handover");

const STATUS_LOOK = { waiting_human: "bg-surface-2 text-warning", human: "bg-accent-soft text-on-accent-soft", ai: "bg-surface-2 text-text-2" } as const;

const Status = ({ status }: { status: AdminDialogDto["status"] }) => {
  const t = useT();
  return <span className={`t-caption shrink-0 rounded-sm px-2 py-1 ${STATUS_LOOK[status]}`}>{t(`adm.dlg.status.${status}`)}</span>;
};

export function AdminMia() {
  const t = useT();
  const { data: me } = useMe();
  useState(() => getDirection() === "tab" && tabStore.set("handover"));
  const tab = tabStore.use();
  const tabs: Tab[] = me?.role === "owner" ? ["handover", "all", "unknown"] : ["handover", "all"];
  return (
    <Screen tab title={t("tab.mia")}>
      <div className="mb-4">
        <ChipLine>
          {tabs.map((x) => (
            <Chip key={x} on={tab === x} onClick={() => tabStore.set(x)}>
              {t(`adm.dlg.tab.${x}`)}
            </Chip>
          ))}
        </ChipLine>
      </div>
      {tab === "unknown" ? <Unknown /> : <List tab={tab} key={tab} />}
    </Screen>
  );
}

function List({ tab }: { tab: DialogTab }) {
  const t = useT();
  const dialogs = useDialogs(tab, true);
  return (
    <Load query={dialogs} skeleton={<RowsSkeleton n={5} className="h-[72px]" />}>
      {(list) =>
        list.length === 0 ? (
          <Empty title={t(tab === "handover" ? "adm.dlg.none" : "adm.empty")} />
        ) : (
          <ul className="overflow-hidden rounded-lg bg-surface">
            {list.map((d) => (
              <li key={d.id} className="border-b border-border last:border-0">
                <button type="button" className="flex w-full flex-col gap-1 px-4 py-3 text-left" onClick={() => go(`/admin/dialogs/${d.id}`)}>
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="t-strong truncate">{d.name}</span>
                    <Status status={d.status} />
                  </span>
                  <span className="t-small line-clamp-2 text-text-2">{d.lastText}</span>
                  <span className="t-caption text-text-2">{dateTime(d.lastAt, t.lang)}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      }
    </Load>
  );
}

function Unknown() {
  const t = useT();
  const questions = useUnknown(true);
  return (
    <Load query={questions} skeleton={<RowsSkeleton n={4} className="h-24" />}>
      {(list) =>
        list.length === 0 ? (
          <Empty title={t("adm.dlg.none.unknown")} />
        ) : (
          <ul className="flex flex-col gap-3">
            {list.map((q) => (
              <li key={q.key} className="rounded-lg bg-surface p-4">
                <p className="t-body break-words">{q.sample}</p>
                <p className="t-caption mt-1 text-text-2">{t("adm.dlg.times", { n: q.count })}</p>
                <button
                  type="button"
                  className="t-strong -mb-2 flex min-h-11 items-center gap-1 text-accent"
                  onClick={() => {
                    kbDraft.set({ title: q.sample.slice(0, 120), answers: q.key });
                    go("/admin/kb/new");
                  }}
                >
                  {t("adm.dlg.add_answer")}
                  <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )
      }
    </Load>
  );
}

export function AdminDialog({ id }: { id: string }) {
  const dialog = useDialog(id);
  return (
    <Screen>
      <Load query={dialog} skeleton={<RowsSkeleton n={4} className="h-16" />}>
        {(d) => <Chat dialog={d} />}
      </Load>
    </Screen>
  );
}

function Chat({ dialog: d }: { dialog: AdminDialogDto }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  useChatScroll(d.messages.at(-1)?.id);
  const who = (m: MiaMessageDto, before: MiaMessageDto | undefined) =>
    m.role === before?.role || m.role === "system" ? undefined : m.role === "user" ? d.name : t(m.role === "manager" ? "adm.dlg.who.manager" : "adm.dlg.status.ai");
  const send = async (text: string) => {
    setBusy(true);
    const sent = await replyTo(d.id, text);
    setBusy(false);
    return sent;
  };
  return (
    <div className="chat flex min-h-[calc(100dvh-40px-var(--safe-top)-var(--safe-bottom))] flex-col">
      <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="t-h2 min-w-0 flex-1 truncate">{d.name}</h1>
        <Status status={d.status} />
        <div className="flex w-full flex-wrap gap-2 empty:hidden">
          {d.username && (
            <Button small look="plain" onClick={() => openTelegramLink(`https://t.me/${d.username}`)}>
              @{d.username}
            </Button>
          )}
          {d.status !== "ai" && (
            <Button small look="soft" onClick={() => void releaseDialog(d.id)}>
              {t("adm.dlg.release")}
            </Button>
          )}
        </div>
      </header>
      <div className="mb-4 flex flex-1 flex-col items-start gap-3">
        {d.messages.map((m, i) => (
          <Message key={m.id} message={m} products={d.products} side="team" shop={false} who={who(m, d.messages[i - 1])} />
        ))}
      </div>
      {d.example ? <p className="t-small rounded-lg bg-accent-soft p-3 text-on-accent-soft">{t("demo.example")}</p> : <Composer label={t("adm.dlg.reply")} maxLength={3000} busy={busy} onSend={send} />}
    </div>
  );
}
