import type { ButtonHTMLAttributes } from "react";

const LOOK = {
  primary: "bg-accent text-on-accent active:bg-accent-hover",
  soft: "bg-accent-soft text-on-accent-soft",
  plain: "bg-surface text-text border border-border",
  danger: "bg-surface text-danger border border-border",
} as const;

/** The look alone, for a link that is a button to the eye. */
export const buttonClass = (look: keyof typeof LOOK = "primary", small = false, block = false): string =>
  `inline-flex items-center justify-center gap-2 rounded-lg transition-opacity disabled:opacity-40 ${small ? "h-10 px-4 text-[14px] font-semibold" : "t-button min-h-[50px] px-5 py-2"} ${block ? "w-full" : ""} ${LOOK[look]}`;

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: keyof typeof LOOK;
  small?: boolean;
  block?: boolean;
  loading?: boolean;
}

export function Button({ look = "primary", small, block, loading, className = "", children, disabled, ...rest }: Props) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${buttonClass(look, small, block)} ${className}`}
      {...rest}
    >
      {loading ? <span className="pulse-dots" aria-hidden="true" /> : children}
    </button>
  );
}
