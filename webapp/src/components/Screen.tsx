// A screen: paddings, Telegram's BackButton, the way it appears (05-design §7) and the scroll position on the way back.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { calm } from "../lib/motion";
import { back, getDirection, restoreScroll } from "../lib/nav";
import { showBackButton, tg } from "../lib/telegram";
import { useT } from "../texts";
import { ChevronLeft } from "lucide-react";

interface Props {
  title?: string;
  /** Right of the title. */
  aside?: ReactNode;
  /** A main tab: no «back», room for the navigation. */
  tab?: boolean;
  /** «Back» on a tab that was opened from a deeper screen. */
  back?: boolean;
  /** Before «back»: false = stay (an unsaved form). */
  leave?: () => Promise<boolean>;
  /** Content from edge to edge (the product gallery). */
  bleed?: boolean;
  children: ReactNode;
}

const ENTER = { forward: "enter-forward", back: "enter-back", tab: "enter-tab" } as const;

export function Screen({ title, aside, tab = false, back: wayBack = !tab, leave, bleed = false, children }: Props) {
  const t = useT();
  const [enter] = useState(() => (calm() ? "" : ENTER[getDirection()]));
  useLayoutEffect(restoreScroll, []);
  const mayLeave = useRef(leave);
  mayLeave.current = leave;
  const goBack = useCallback(() => void (async () => (!mayLeave.current || (await mayLeave.current())) && back())(), []);
  useEffect(() => (wayBack ? showBackButton(goBack) : undefined), [wayBack, goBack]);
  return (
    <main className={`${enter} ${bleed ? "pt-[var(--safe-top)]" : "px-5 pt-[calc(16px+var(--safe-top))]"} ${tab ? "pb-[calc(80px+var(--safe-bottom))]" : "pb-[calc(24px+var(--safe-bottom))]"}`}>
      {/* A plain browser has no BackButton of Telegram's. */}
      {wayBack && !tg && (
        <button type="button" onClick={goBack} aria-label={t("dlg.promo.back")} className={`z-10 flex size-11 items-center justify-center rounded-full bg-surface ${bleed ? "fixed top-4 left-4" : "mb-2 -ml-2"}`}>
          <ChevronLeft size={22} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
      {(title || aside) && (
        <header className="mb-4 flex min-h-11 items-center justify-between gap-3">
          <h1 className="t-display min-w-0">{title}</h1>
          {aside}
        </header>
      )}
      {children}
    </main>
  );
}
