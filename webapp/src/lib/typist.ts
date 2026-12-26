// Mia's words come by sentences, all at once; on the screen they are written letter by letter at an even pace.
import { calm } from "./motion";
import { common, cut, PACE, paceOf } from "./pace";
import { createStore } from "./store";

/** A page in the background draws no frames: the answer must not wait for it. */
const LONGEST_MS = 2500;

/** What is on the screen now. */
export const written = createStore("");

let target = "";
let at = 0;
let pace = PACE;
let last = false;
let frame = 0;
let before = 0;
let done: (() => void) | null = null;

function show(n: number): void {
  at = Math.min(n, target.length);
  written.set(cut(target, Math.floor(at)));
  if (at < target.length) return;
  cancelAnimationFrame(frame);
  frame = 0;
  done?.();
  done = null;
}

function step(now: number): void {
  const ms = Math.min(50, Math.max(0, now - before));
  before = now;
  pace = paceOf(pace, target.length - at, ms, last);
  frame = requestAnimationFrame(step);
  show(at + (pace * ms) / 1000);
}

/** The text as it is known now; an earlier one that was wrong is corrected from the first different letter. */
export function write(text: string): void {
  at = Math.min(at, common(written.get(), text));
  target = text;
  if (calm() || document.hidden) return show(text.length);
  if (frame || at >= text.length) return show(at);
  before = performance.now();
  frame = requestAnimationFrame(step);
}

/** Nothing more will come. Resolves when the last letter is there. */
export function finishWriting(): Promise<void> {
  if (at >= target.length) return Promise.resolve();
  last = true;
  return new Promise((resolve) => {
    done = resolve;
    setTimeout(() => done === resolve && show(target.length), LONGEST_MS);
  });
}

export function newPage(): void {
  cancelAnimationFrame(frame);
  frame = at = 0;
  target = "";
  pace = PACE;
  last = false;
  done?.();
  done = null;
  written.set("");
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && frame) show(target.length);
});
