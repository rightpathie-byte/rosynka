// Open sheets: while there is one, Telegram's bottom buttons are hidden (05-design §3).
import { useEffect } from "react";
import { createStore } from "./store";

export const openSheets = createStore(0);

export function useLayer(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    openSheets.set((n) => n + 1);
    return () => openSheets.set((n) => n - 1);
  }, [open]);
}
