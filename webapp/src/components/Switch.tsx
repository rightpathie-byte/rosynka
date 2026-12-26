// On / off, and one of two or three.
import type { ReactNode } from "react";
import { haptic } from "../lib/telegram";

export const Knob = ({ on }: { on: boolean }) => (
  <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "bg-accent" : "bg-border"}`}>
    <span className={`size-6 rounded-full bg-surface transition-transform ${on ? "translate-x-5" : ""}`} />
  </span>
);

/** A line with a switch at its end. */
export function SwitchRow({ on, onChange, hint, className = "", children }: { on: boolean; onChange: (on: boolean) => void; hint?: string; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`t-body flex min-h-11 w-full items-center justify-between gap-3 text-left ${className}`}
      onClick={() => {
        haptic.select();
        onChange(!on);
      }}
    >
      <span>
        {children}
        {hint && <span className="t-small block text-text-2">{hint}</span>}
      </span>
      <Knob on={on} />
    </button>
  );
}

export function Segment<T extends string>({ value, options, onChange, label, block }: { value: T; options: readonly { value: T; text: string }[]; onChange: (v: T) => void; label: string; block?: boolean }) {
  return (
    <span role="radiogroup" aria-label={label} className={`flex rounded-md bg-surface-2 p-1 ${block ? "w-full" : ""}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={`t-small h-9 rounded-sm ${block ? "min-w-0 flex-1 truncate px-1" : "px-3"} ${value === o.value ? "bg-accent text-on-accent" : ""}`}
          onClick={() => {
            if (value === o.value) return;
            haptic.select();
            onChange(o.value);
          }}
        >
          {o.text}
        </button>
      ))}
    </span>
  );
}
