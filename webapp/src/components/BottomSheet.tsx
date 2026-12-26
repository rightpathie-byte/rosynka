// Bottom sheet (05-design §4): rises in 280 ms; a tap outside, Escape or the handle dragged down closes it.
// Only the handle drags: a draggable body would block scrolling of long content.
import { AnimatePresence, useDragControls } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../lib/layers";
import { calm, from } from "../lib/motion";

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  /** Stays at the bottom while the content scrolls. */
  footer?: ReactNode;
  children?: ReactNode;
}

export function BottomSheet({ open, onClose, title, footer, children }: Props) {
  const drag = useDragControls();
  const still = calm();
  useLayer(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);
  const away = still ? { opacity: 0 } : { y: "100%" };
  const duration = still ? 0 : 0.28;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40">
          <m.div className="absolute inset-0 bg-overlay" initial={from({ opacity: 0 })} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration }} onClick={onClose} />
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-xl bg-surface shadow-[var(--shadow-sheet)]"
            initial={from(away)}
            animate={still ? { opacity: 1 } : { y: 0 }}
            exit={away}
            transition={{ duration, ease: [0.2, 0.8, 0.2, 1] }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => info.offset.y > 80 && onClose()}
          >
            <div className="flex h-7 shrink-0 touch-none items-center justify-center" onPointerDown={(e) => drag.start(e)}>
              <div className="h-1 w-9 rounded-full bg-border" />
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-4">
              {title && <h2 className="t-h3 mb-3">{title}</h2>}
              {children}
            </div>
            <div className="shrink-0 px-5 pt-2 pb-[calc(16px+var(--safe-bottom))]">{footer}</div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
