// A question with one or two answers, asked from anywhere: `await ask({…})`.
import { createStore } from "./store";

export type Answer = "ok" | "other" | null;

export interface DialogState {
  title: string;
  lines?: string[];
  ok: string;
  other?: string;
  danger?: boolean;
  answer: (a: Answer) => void;
}

export const dialogStore = createStore<DialogState | null>(null);

/** null = closed without an answer. */
export function ask(question: Omit<DialogState, "answer">): Promise<Answer> {
  dialogStore.get()?.answer(null);
  return new Promise((resolve) =>
    dialogStore.set({
      ...question,
      answer: (a) => {
        dialogStore.set(null);
        resolve(a);
      },
    }),
  );
}
