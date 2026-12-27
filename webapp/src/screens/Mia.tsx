// S-AI (AI-01, F-AI1): the chat with Mia.
import { Headset } from "lucide-react";
import { useEffect, useState } from "react";
import type { MiaDialogDto } from "../../../shared/types";
import { MAX_QUESTION } from "../../../shared/constants";
import { asking, askAgain, askQuestion, callManager, useMia } from "../api/mia";
import { useShop } from "../api/queries";
import { Button } from "../components/Button";
import { ChatLog } from "../components/ChatLog";
import { Chip } from "../components/Chip";
import { Composer } from "../components/Composer";
import { Bubble, Message, Typing } from "../components/Messages";
import { MiaFace } from "../components/MiaFace";
import { Screen } from "../components/Screen";
import { Bone, Load } from "../components/States";
import { ask } from "../lib/dialog";
import { showError } from "../lib/errors";
import { getDirection, miaTopic } from "../lib/nav";
import { SHOP_NAME } from "../lib/shopName";
import { written } from "../lib/typist";
import { useT } from "../texts";

const CHIPS = ["mia.chip.dry", "mia.chip.pores", "mia.chip.delivery", "mia.chip.return"] as const;
/** The counter appears for the last questions of the day. */
const FEW = 5;
/** The server sends no more: the beginning of a long chat is not here. */
const FULL = 50;

export function Mia() {
  // Opened from a product or an order, not by its tab: there is a way back.
  const [deeper] = useState(() => getDirection() === "forward");
  const t = useT();
  const dialog = useMia();
  const call = async () => {
    if ((await ask({ title: t("mia.human.title"), lines: [t("mia.human.text")], ok: t("mia.human.ok"), other: t("adm.no") })) === "ok") await callManager().catch(showError);
  };
  return (
    <Screen tab back={deeper}>
      <div className="chat flex h-[calc(100dvh-96px-var(--safe-top)-var(--safe-bottom))] flex-col">
        <header className="flex shrink-0 items-center gap-3 pb-3">
          <MiaFace className="size-10 rounded-bl-sm" iconSize={20} />
          <div className="min-w-0 flex-1">
            <h1 className="t-h3">{t("mia.title")}</h1>
            <p className="t-caption text-text-2">{t("mia.subtitle")}</p>
          </div>
          {dialog.data?.status === "ai" && (
            <button type="button" aria-label={t("mia.human")} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface" onClick={() => void call()}>
              <Headset size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </header>
        <Load
          query={dialog}
          skeleton={
            <div className="flex flex-col gap-3">
              <Bone className="h-24 w-4/5 rounded-md" />
              <Bone className="h-11 w-1/2 self-end rounded-md" />
              <Bone className="h-32 w-4/5 rounded-md" />
            </div>
          }
        >
          {(d) => <Chat dialog={d} />}
        </Load>
      </div>
    </Screen>
  );
}

function Chat({ dialog: d }: { dialog: MiaDialogDto }) {
  const t = useT();
  const asked = asking.use();
  const now = asked?.kept && d.messages.some((m) => m.id === asked.kept) ? null : asked;
  const topic = miaTopic.use();
  const shop = useShop();
  const busy = now !== null && !now.failed;
  const people = d.status !== "ai";
  const send = (text: string) => void askQuestion(text, topic?.context);
  // «Нічого не знайшли» of the search asks by itself.
  useEffect(() => {
    const question = topic?.question;
    if (!question) return;
    miaTopic.set(null);
    void askQuestion(question);
  }, [topic]);
  const hello = topic?.hello ?? (d.messages.length < FULL ? t("mia.hello", { shop_name: shop.data?.name ?? SHOP_NAME }) : null);
  return (
    <>
      <ChatLog live busy={busy} said={now?.question}>
        {!topic?.hello && hello && <Bubble>{hello}</Bubble>}
        {d.messages.map((m) => (
          <Message key={m.id} message={m} products={d.products} side="buyer" />
        ))}
        {topic?.hello && <Bubble>{topic.hello}</Bubble>}
        {now && <Bubble mine>{now.question}</Bubble>}
        {busy && (now.text ? <Writing text={now.text} /> : !people && <Typing label={t("mia.typing")} />)}
        {now?.failed && <Failure code={now.failed} />}
        {d.messages.length === 0 && !now && !topic && (
          <div className="flex flex-wrap gap-2">
            {CHIPS.map((key) => (
              <Chip key={key} onClick={() => send(t(key))}>
                {t(key)}
              </Chip>
            ))}
          </div>
        )}
      </ChatLog>
      <Composer label={t(people ? "mia.to_manager" : "mia.field")} maxLength={MAX_QUESTION} busy={busy} onSend={send}>
        <p className="t-caption mt-2 text-center text-text-2">{people ? t("mia.with_manager") : d.left <= FEW ? t("mia.left", { n: d.left }) : t("mia.disclaimer")}</p>
      </Composer>
    </>
  );
}

/** The rest of a word already has its place, or the word would jump to the next line when it stops fitting. */
function Writing({ text }: { text: string }) {
  const shown = written.use();
  return (
    <Bubble>
      {shown}
      <span className="opacity-0">{/^\S*/.exec(text.slice(shown.length))![0]}</span>
    </Bubble>
  );
}

function Failure({ code }: { code: NonNullable<NonNullable<ReturnType<typeof asking.get>>["failed"]> }) {
  const t = useT();
  const limit = code === "AI_LIMIT_USER";
  return (
    <>
      <Bubble>{t(limit ? "mia.limit" : code === "RATE_LIMITED" ? "err.rate" : "mia.failed")}</Bubble>
      <div className="flex flex-wrap gap-2">
        {!limit && (
          <Button small look="soft" onClick={() => void askAgain()}>
            {t("mia.again")}
          </Button>
        )}
        <Button small look="plain" onClick={() => void callManager().catch(showError)}>
          {t("mia.human")}
        </Button>
      </div>
    </>
  );
}
