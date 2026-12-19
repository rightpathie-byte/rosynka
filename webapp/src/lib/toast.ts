// One toast at a time (05-design §4): the new one takes the place of the old.
import { createStore } from "./store";

export interface ToastState {
  id: number;
  text: string;
  kind: "info" | "success" | "error";
  action?: { label: string; run: () => void };
}

const TOAST_MS = 3000;
export const toastStore = createStore<ToastState | null>(null);
let last = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string, kind: ToastState["kind"] = "info", action?: ToastState["action"]): void {
  toastStore.set({ id: ++last, text, kind, action });
  clearTimeout(timer);
  timer = setTimeout(() => toastStore.set(null), action ? TOAST_MS + 2000 : TOAST_MS);
}

export function hideToast(): void {
  clearTimeout(timer);
  toastStore.set(null);
}
