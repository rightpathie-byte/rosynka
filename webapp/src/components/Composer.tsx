// The field a message is written in: it stays at the bottom, above the tabs or above the keyboard.
import { ArrowUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { haptic } from "../lib/telegram";
import { typing } from "../lib/keyboard";
import { useT } from "../texts";

interface Props {
  label: string;
  maxLength: number;
  /** Nothing can be sent now, but the next words may be typed. */
  busy?: boolean;
  tab?: boolean;
  onSend: (text: string) => void | Promise<boolean>;
  children?: ReactNode;
}

export function Composer({ label, maxLength, busy = false, tab = false, onSend, children }: Props) {
  const t = useT();
  const typed = typing.use();
  const [text, setText] = useState("");
  const words = text.trim();
  const send = () => {
    if (!words || busy) return;
    haptic.light();
    setText("");
    // Not sent: the words come back.
    void Promise.resolve(onSend(words)).then((sent) => sent === false && setText(words));
  };
  return (
    <div data-chat className={`sticky z-10 -mx-5 bg-bg px-5 pt-2 pb-2 ${typed ? "bottom-0" : tab ? "bottom-[calc(56px+var(--safe-bottom))]" : "bottom-0 pb-[calc(12px+var(--safe-bottom))]"}`}>
      <form
        className="flex items-end gap-2 rounded-lg border border-border bg-surface p-1.5 pl-4 focus-within:border-accent"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          rows={1}
          aria-label={label}
          placeholder={label}
          enterKeyHint="send"
          maxLength={maxLength}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            send();
          }}
          className="t-input max-h-32 min-h-10 min-w-0 flex-1 resize-none bg-transparent py-2 text-text outline-none [field-sizing:content] placeholder:text-text-2"
        />
        {/* The tap must not take the focus from the field: the keyboard would close and the whole page would jump. A
            `disabled` button gets no events, and the focus goes away through it — so it only says that it is off. */}
        <button
          type="submit"
          aria-disabled={!words || busy}
          aria-label={t("mia.send")}
          onMouseDown={(e) => e.preventDefault()}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-opacity aria-disabled:opacity-40"
        >
          <ArrowUp size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </form>
      {children}
    </div>
  );
}
