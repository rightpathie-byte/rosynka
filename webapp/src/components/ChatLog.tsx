// The words of a chat. Only this list scrolls: the page and the field under it never move, whatever is said.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { calm } from "../lib/motion";
import { arrived, rise, type Motion } from "../lib/rise";

/** Closer to the end than this, the reader is following the talk. */
const NEAR = 100;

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
  const gap = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const glide = useRef<(force?: boolean) => void>(() => undefined);

  useLayoutEffect(() => {
    const el = log.current!;
    let near = true;
    let touched = false;
    let frame = 0;
    const end = () => el.scrollHeight - el.clientHeight;
    const room = () => el.clientHeight - (gap.current!.offsetTop - el.offsetTop);
    // Where the first word belongs for the last one to lie on the field: below the top while the talk is short, above it
    // when the talk is longer than the list.
    const place = () => room() - words.current!.offsetHeight;
    // One movement for both: a short talk is lowered by the empty space above it, a long one is scrolled. Not by a
    // `transform`: on iPhone it does not change together with the scroll position.
    let space = 0;
    let now: Motion = { at: 0, speed: 0 };
    const put = (at: number) => {
      space = Math.max(0, at);
      gap.current!.style.height = `${space}px`;
      el.scrollTop = Math.max(0, -at);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const jump = () => {
      stop();
      put(place());
    };
    glide.current = (force = false) => {
      near ||= force;
      if (!near || touched || frame) return;
      if (calm()) return jump();
      let last = performance.now();
      // The browser may round the position: ours is exact.
      now = { at: space - el.scrollTop, speed: 0 };
      const step = (time: number) => {
        const to = place();
        now = rise(now, to, time - last);
        last = Math.max(last, time);
        if (arrived(now, to)) return jump();
        put(now.at);
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const seen = () => {
      if (!frame) near = end() - el.scrollTop < NEAR;
    };
    // A talk that fits has nothing to scroll: it finishes its way under the finger.
    const hold = () => {
      if (place() < 0) stop();
    };
    const touch = () => {
      touched = true;
      hold();
    };
    const release = () => {
      touched = false;
      seen();
      glide.current();
    };
    jump();
    let height = room();
    let length = words.current!.offsetHeight;
    const grown = new ResizeObserver(() => {
      const by = room() - height;
      // The keyboard or a longer question has changed the list itself: its last words stay in their place above the field.
      if (by !== 0) {
        if (frame) put((now.at += by));
        else if (near) put(height + by - length);
        else if (place() > 0) jump();
      }
      height += by;
      length = words.current!.offsetHeight;
      glide.current();
    });
    grown.observe(el);
    grown.observe(words.current!);
    const on = { passive: true } as const;
    el.addEventListener("scroll", seen, on);
    el.addEventListener("wheel", hold, on);
    el.addEventListener("touchstart", touch, on);
    el.addEventListener("touchend", release, on);
    el.addEventListener("touchcancel", release, on);
    return () => {
      stop();
      grown.disconnect();
      el.removeEventListener("scroll", seen);
      el.removeEventListener("wheel", hold);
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
    <div ref={log} className="chat-log no-bar -mx-5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
      <div ref={gap} />
      <div ref={words} className="flex flex-col items-start gap-3 pb-3" aria-live={live ? "polite" : undefined} aria-busy={busy}>
        {children}
      </div>
    </div>
  );
}
