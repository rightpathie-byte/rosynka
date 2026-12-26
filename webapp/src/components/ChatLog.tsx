// The words of a chat. Only this list scrolls: the page and the field under it never move, whatever is said.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { calm } from "../lib/motion";

/** Closer to the end than this, the reader is following the talk. */
const NEAR = 100;
/** The list covers 63% of the way to its end in this time. */
const GLIDE_MS = 130;

interface Props {
  /** Another value = the reader has said something: to the end, wherever they were. */
  said?: unknown;
  /** The answer is being written: a screen reader waits for all of it. */
  busy?: boolean;
  live?: boolean;
  children: ReactNode;
}

export function ChatLog({ said, busy, live, children }: Props) {
  const log = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const glide = useRef<(force?: boolean) => void>(() => undefined);

  useLayoutEffect(() => {
    const el = log.current!;
    let near = true;
    let touched = false;
    let frame = 0;
    const end = () => el.scrollHeight - el.clientHeight;
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const jump = () => {
      stop();
      el.scrollTop = end();
    };
    glide.current = (force = false) => {
      near ||= force;
      if (!near || touched || frame) return;
      if (calm()) return jump();
      let last = performance.now();
      // The browser may round the position: ours is exact.
      let at = el.scrollTop;
      const step = (now: number) => {
        const left = end() - at;
        if (left < 1) return jump();
        at += left * (1 - Math.exp(-Math.min(24, Math.max(0, now - last)) / GLIDE_MS));
        last = now;
        el.scrollTop = at;
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const seen = () => {
      if (!frame) near = end() - el.scrollTop < NEAR;
    };
    const touch = () => {
      touched = true;
      stop();
    };
    const release = () => {
      touched = false;
      seen();
      glide.current();
    };
    jump();
    const grown = new ResizeObserver((what) => {
      // The keyboard or a longer question has changed the list itself: its last words stay in their place above the field.
      if (!what.some((x) => x.target === el)) glide.current();
      else if (near) jump();
    });
    grown.observe(el);
    grown.observe(words.current!);
    const on = { passive: true } as const;
    el.addEventListener("scroll", seen, on);
    el.addEventListener("wheel", stop, on);
    el.addEventListener("touchstart", touch, on);
    el.addEventListener("touchend", release, on);
    el.addEventListener("touchcancel", release, on);
    return () => {
      stop();
      grown.disconnect();
      el.removeEventListener("scroll", seen);
      el.removeEventListener("wheel", stop);
      el.removeEventListener("touchstart", touch);
      el.removeEventListener("touchend", release);
      el.removeEventListener("touchcancel", release);
    };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (!first.current && said) glide.current(true);
    first.current = false;
  }, [said]);

  return (
    <div ref={log} className="chat-log no-bar -mx-5 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-5">
      <div ref={words} className="mt-auto flex flex-col items-start gap-3 pb-3" aria-live={live ? "polite" : undefined} aria-busy={busy}>
        {children}
      </div>
    </div>
  );
}
