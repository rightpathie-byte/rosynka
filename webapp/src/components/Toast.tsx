import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, CircleAlert } from "lucide-react";
import { createPortal } from "react-dom";
import { calm, from } from "../lib/motion";
import { hideToast, toastStore } from "../lib/toast";

/** Above the tabs and the main button (05-design §4). */
export function Toast() {
  const toast = toastStore.use();
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+var(--dock,0px)+var(--safe-bottom))] z-50 flex justify-center px-4" aria-live="polite">
      <AnimatePresence mode="wait">
        {toast && (
          <m.div
            key={toast.id}
            initial={from(calm() ? { opacity: 0 } : { opacity: 0, y: 12 })}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="t-body pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-text shadow-[var(--shadow-toast)]"
          >
            {toast.kind === "success" && <Check size={18} strokeWidth={1.75} className="text-success" aria-hidden="true" />}
            {toast.kind === "error" && <CircleAlert size={18} strokeWidth={1.75} className="text-danger" aria-hidden="true" />}
            <span className="line-clamp-4">{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="t-strong -my-2 shrink-0 py-2 text-accent"
                onClick={() => {
                  toast.action?.run();
                  hideToast();
                }}
              >
                {toast.action.label}
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
