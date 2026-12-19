import type { ReactNode } from "react";
import { haptic } from "../lib/telegram";

export function Chip({ on = false, onClick, children, surface = "bg-surface" }: { on?: boolean; onClick: () => void; children: ReactNode; surface?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        haptic.select();
        onClick();
      }}
      className={`t-small h-9 shrink-0 rounded-md px-3.5 whitespace-nowrap transition-colors ${on ? "bg-accent text-on-accent" : `${surface} text-text`}`}
    >
      {children}
    </button>
  );
}

/** Chips in one line that scrolls from edge to edge. */
export const ChipLine = ({ children }: { children: ReactNode }) => <div className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5">{children}</div>;
