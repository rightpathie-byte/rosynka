// Moving between screens: direction for the transition, scroll position on the way back, «back» that always works.
import { navigate } from "wouter/use-hash-location";
import type { MiaContext } from "../../../shared/types";
import { createStore } from "./store";

/** What Mia's chat was opened from. */
export interface MiaTopic {
  /** A product or an order the next questions are about. */
  context?: MiaContext;
  /** Mia's first words about it. */
  hello?: string;
  /** Asked at once («Шукаю: …»). */
  question?: string;
}
export const miaTopic = createStore<MiaTopic | null>(null);

export type Direction = "forward" | "back" | "tab";

let depth = 0;
let direction: Direction = "tab";
const scrolls = new Map<string, number>();

const here = () => location.hash.replace(/^#/, "") || "/";

if (typeof window !== "undefined") {
  history.scrollRestoration = "manual";
  // navigate() uses pushState, which fires no popstate: what comes here is a real «back».
  window.addEventListener("popstate", () => {
    direction = "back";
    depth = Math.max(0, depth - 1);
  });
}

export const getDirection = (): Direction => direction;

/** A deeper screen. */
export function go(to: string): void {
  if (to === here()) return;
  scrolls.set(here(), window.scrollY);
  scrolls.delete(to);
  direction = "forward";
  depth++;
  navigate(to);
}

/** A main tab, or a screen that takes the place of the current one: nothing piles up in the history. */
export function replace(to: string): void {
  miaTopic.set(null);
  scrolls.delete(to);
  direction = "tab";
  navigate(to, { replace: true });
}

/** Opened by a deep link there is nothing to go back to: home, and in the admin part one level up. */
export function back(): void {
  if (depth > 0) history.back();
  else {
    direction = "back";
    const path = here().split("?")[0]!;
    navigate(path.startsWith("/admin/") ? path.slice(0, path.lastIndexOf("/")) : "/", { replace: true });
  }
}

/** Called by a screen when it appears. */
export function restoreScroll(): void {
  window.scrollTo(0, direction === "back" ? (scrolls.get(here()) ?? 0) : 0);
}

export function askMia(topic: MiaTopic): void {
  miaTopic.set(topic);
  go("/mia");
}
