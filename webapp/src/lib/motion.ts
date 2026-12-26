// When nothing should move: the system's «reduce motion» and weak Android phones (05-design §3, §7).
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
/** Telegram for Android puts the phone's class into the user agent: «Telegram-Android/11.3.3 (… ; LOW)». */
export const isWeakPhone = /Telegram-Android\/[^)]*\bLOW\b/i.test(navigator.userAgent);

export const calm = (): boolean => isWeakPhone || reduced.matches;

let ready = false;
/** For <LazyMotion>. */
export const loadAnimations = () =>
  import("./animations").then(({ domDrag }) => {
    ready = true;
    return domDrag;
  });
/**
 * Where an appearing element starts from. Until the engine is here it is simply in its place: without the engine
 * nothing would bring it there.
 */
export const from = <T,>(start: T): T | false => ready && start;

/** The catalog photo flies along an arc to the cart in the navigation (or down to the button), 350 ms. */
export function flyToCart(from: Element | null): void {
  if (!from || calm()) return;
  const start = from.getBoundingClientRect();
  if (start.width === 0) return;
  const target = document.querySelector("[data-cart-target]");
  const end = target?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2 - 12, window.innerHeight - 24, 24, 24);
  const ghost = from.cloneNode(true) as HTMLElement;
  const size = Math.min(start.width, 160);
  Object.assign(ghost.style, { position: "fixed", left: `${start.left + (start.width - size) / 2}px`, top: `${start.top + (start.height - size) / 2}px`, width: `${size}px`, height: `${size}px`, margin: "0", zIndex: "60", pointerEvents: "none", borderRadius: "999px", overflow: "hidden" });
  ghost.setAttribute("aria-hidden", "true");
  document.body.appendChild(ghost);
  const dx = end.left + end.width / 2 - (start.left + start.width / 2);
  const dy = end.top + end.height / 2 - (start.top + start.height / 2);
  const scale = 22 / size;
  const flight = ghost.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.45}px, ${Math.min(dy * 0.15, 0) - 60}px) scale(${(1 + scale) / 2})`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.6 },
    ],
    { duration: 350, easing: "cubic-bezier(.2,.8,.2,1)" },
  );
  const land = () => {
    ghost.remove();
    target?.animate([{ transform: "scale(1)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 200 });
  };
  flight.onfinish = land;
  flight.oncancel = land;
}
