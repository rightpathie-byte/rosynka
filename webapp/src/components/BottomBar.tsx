// Telegram's native MainButton and SecondaryButton; in a plain browser (and on `inPage` screens) — the same on the page.
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { typing } from "../lib/keyboard";
import { openSheets } from "../lib/layers";
import { haptic, hasSecondaryButton, onMainButton, setMainButton, showSecondaryButton, tg } from "../lib/telegram";
import { Button } from "./Button";

interface Act {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  progress?: boolean;
}

interface Props {
  main?: Act;
  second?: Omit<Act, "progress">;
  /** Our own button inside Telegram too: on iPhone the native one may lose its text on a form with a keyboard. */
  inPage?: boolean;
  /** The screen has the tabs below. */
  aboveTabs?: boolean;
}

const HIDDEN = { text: "", visible: false, active: false, progress: false };

export function BottomBar({ main, second, inPage = false, aboveTabs = false }: Props) {
  const typed = typing.use();
  const covered = openSheets.use() > 0 || typed;
  const nativeMain = tg !== null && !inPage;
  const nativeSecond = nativeMain && hasSecondaryButton;
  const cb = useRef({ main, second });
  cb.current = { main, second };
  const shown = useRef(false);
  const visible = !!main && !covered;
  const text = main?.text ?? "";
  const active = !main?.disabled;
  const progress = main?.progress ?? false;

  useEffect(() => {
    if (!nativeMain) return;
    const off = onMainButton(() => cb.current.main?.onClick());
    return () => {
      off();
      shown.current = false;
      setMainButton(HIDDEN);
    };
  }, [nativeMain]);

  // The first state goes at once; later ones are merged: two changes within one animation of the native button may
  // leave it without a text.
  useEffect(() => {
    if (!nativeMain) return;
    const apply = () => setMainButton(visible ? { text, visible, active, progress } : HIDDEN);
    if (!shown.current || progress) {
      shown.current = true;
      apply();
      return;
    }
    const timer = setTimeout(apply, 80);
    return () => clearTimeout(timer);
  }, [nativeMain, visible, text, active, progress]);

  const secondText = second && !covered ? second.text : "";
  const secondActive = !second?.disabled;
  useEffect(() => {
    if (!nativeSecond || !secondText) return;
    return showSecondaryButton(secondText, secondActive, () => cb.current.second?.onClick());
  }, [nativeSecond, secondText, secondActive]);

  const ownMain = !nativeMain && main;
  const ownSecond = !nativeSecond && second;
  const rows = Number(!!ownMain) + Number(!!ownSecond);
  // The toast stands above the button of the page.
  useEffect(() => {
    document.documentElement.style.setProperty("--dock", `${rows * 58}px`);
    return () => void document.documentElement.style.removeProperty("--dock");
  }, [rows]);
  if (rows === 0) return null;
  return (
    <>
      <div style={{ height: rows * 58 + 24 }} />
      {!typed && createPortal(
        <div className={`fixed inset-x-0 z-20 flex flex-col gap-2 bg-bg px-5 pt-2 ${aboveTabs ? "bottom-[calc(56px+var(--safe-bottom))] pb-2" : "bottom-0 pb-[calc(12px+var(--safe-bottom))]"}`}>
          {ownSecond && (
            <Button block look="plain" disabled={ownSecond.disabled} onClick={ownSecond.onClick}>
              {ownSecond.text}
            </Button>
          )}
          {ownMain && (
            <Button
              block
              disabled={ownMain.disabled}
              loading={ownMain.progress}
              onClick={() => {
                haptic.light();
                ownMain.onClick();
              }}
            >
              {ownMain.text}
            </Button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
