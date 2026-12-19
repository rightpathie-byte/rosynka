// «− N +» (05-design §4).
import { Minus, Plus, Trash2 } from "lucide-react";
import { MAX_QTY } from "../../../shared/constants";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT } from "../texts";

interface Props {
  qty: number;
  max: number;
  onChange: (qty: number) => void;
  /** In the cart the last «−» is a bin. */
  bin?: boolean;
  name: string;
}

const ROUND = "flex size-9 shrink-0 items-center justify-center rounded-full";

export function Stepper({ qty, max, onChange, bin, name }: Props) {
  const t = useT();
  const top = Math.min(max, MAX_QTY);
  const change = (n: number) => {
    haptic.light();
    onChange(n);
  };
  const Less = bin && qty === 1 ? Trash2 : Minus;
  return (
    <div className="flex items-center" role="group" aria-label={name}>
      <button type="button" className={`${ROUND} bg-surface-2`} aria-label={qty === 1 ? t("a11y.remove", { name }) : t("a11y.less")} onClick={() => change(qty - 1)}>
        <Less size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <span key={qty} className="t-strong roll min-w-7 text-center tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        className={`${ROUND} ${qty >= top ? "bg-surface-2 text-text-2 opacity-40" : "bg-accent text-on-accent"}`}
        aria-label={t("a11y.more")}
        aria-disabled={qty >= top}
        onClick={() => {
          if (qty < top) return change(qty + 1);
          haptic.warning();
          toast(t("stepper.max"));
        }}
      >
        <Plus size={18} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}
