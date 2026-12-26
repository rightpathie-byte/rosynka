// A chat stays at its end while new words come, unless the reader has scrolled up.
import { useEffect, useLayoutEffect, useRef } from "react";

const NEAR = 160;
const page = document.documentElement;
/** Past the end: the browser stops at the last pixel itself. */
const toEnd = () => window.scrollTo(0, page.scrollHeight);

export function useChatScroll(what: unknown): void {
  const near = useRef(true);
  useEffect(() => {
    const seen = () => void (near.current = page.scrollHeight - window.innerHeight - window.scrollY < NEAR);
    // The keyboard has made the window lower: the last words are seen above it.
    const lower = () => {
      if (near.current) toEnd();
    };
    window.addEventListener("scroll", seen, { passive: true });
    window.addEventListener("resize", lower);
    // A screen that slides in from the side makes the phone count the page as wider, and its end as higher.
    document.addEventListener("animationend", lower);
    // Photos and names that come later make the page longer.
    const grown = new ResizeObserver(lower);
    grown.observe(document.body);
    window.visualViewport?.addEventListener("resize", lower);
    return () => {
      grown.disconnect();
      window.removeEventListener("scroll", seen);
      window.removeEventListener("resize", lower);
      document.removeEventListener("animationend", lower);
      window.visualViewport?.removeEventListener("resize", lower);
    };
  }, []);
  useLayoutEffect(() => {
    if (!near.current) return;
    toEnd();
    // The screen itself puts a new page to its top; and the cards under the words get their height a frame later.
    const again = requestAnimationFrame(toEnd);
    return () => cancelAnimationFrame(again);
  }, [what]);
}
