// The on-screen keyboard leaves half of the screen: while somebody types, the navigation and the bottom buttons give
// their place to the field, and the field comes into view (05-design §3).
import { calm } from "./motion";
import { createStore } from "./store";
import { tg } from "./telegram";

/** A text field has the focus on a device with an on-screen keyboard. */
export const typing = createStore(false);

/** The keyboard takes at least this much. */
const KEYBOARD_MIN = 150;
/** Nobody told us that the page was resized: look at the field anyway. */
const SETTLE_MS = 600;
/** iPhone has surely finished its own movement; normally there is nothing left to do. */
const NATIVE_MS = 1000;
/** Twice as fast as the browser's own smooth scrolling. */
const SCROLL_MS = 150;

/**
 * iPhone itself brings the field to the middle of what the keyboard leaves, in one 0.25 s movement. Any scrolling or
 * animation of ours at that time pulls the page the other way, so there we only give it room and keep still.
 */
export const nativeReveal = tg?.platform === "ios" || /iPhone|iPad|iPod/.test(navigator.userAgent);

const NOT_TYPED = ["button", "checkbox", "radio", "range", "submit", "file"];

export function isTextField(el: unknown): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TYPED.includes(el.type));
}

/** The page has jumped by `moved`; the content starts from its old place and glides to the new one. */
function slide(moved: number): void {
  if (nativeReveal || calm() || moved === 0) return;
  document.querySelector("main")?.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: SCROLL_MS, easing: "cubic-bezier(.2,.8,.2,1)" });
}

/** Where the top of the screen ends for a field: its label and Telegram's header are above (index.css). */
const edge = (el: Element) => parseFloat(getComputedStyle(el).scrollMarginTop) || 0;

/**
 * Android: at the moment of the tap the field goes to a place near the top, where no keyboard reaches, so there is one
 * movement. A field that is there already does not move: from the city to the branch below it the page stays still.
 */
function place(el: Element): void {
  const { top } = el.getBoundingClientRect();
  const min = edge(el);
  if (top >= min && top <= min + 160) return;
  const from = window.scrollY;
  window.scrollTo(0, from + top - min - 60);
  slide(window.scrollY - from);
}

/** The keyboard is up: is the field really seen? Usually yes, and nothing happens. */
function check(): void {
  const el = document.activeElement;
  if (!isTextField(el)) return;
  if (el.closest("[role=dialog]")) return el.scrollIntoView({ block: "nearest" });
  const { top, bottom } = el.getBoundingClientRect();
  const height = window.visualViewport?.height ?? window.innerHeight;
  if (top < edge(el) - 30 || bottom > height - 8) place(el);
}

export function watchKeyboard(): void {
  // With a mouse there is no keyboard on the screen, and nothing has to move.
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  const height = () => window.visualViewport?.height ?? window.innerHeight;
  let full = 0;
  let open = false;
  let timer = 0;
  const set = (on: boolean) => {
    // Room to bring the last field of a page up. In pixels: the height of the window is about to change.
    if (on && !typing.get()) document.documentElement.style.setProperty("--typing-room", `${Math.round(window.innerHeight * 0.6)}px`);
    const from = window.scrollY;
    typing.set(on);
    document.documentElement.toggleAttribute("data-typing", on);
    // Without the room a page scrolled to its end moves down: smoothly, not with a jerk.
    if (!on) slide(window.scrollY - from);
  };

  document.addEventListener("focusin", (e) => {
    if (!isTextField(e.target)) return;
    if (!typing.get()) {
      full = height();
      open = false;
    }
    set(true);
    if (!nativeReveal && !e.target.closest("[role=dialog]")) place(e.target);
    clearTimeout(timer);
    timer = window.setTimeout(check, nativeReveal ? NATIVE_MS : SETTLE_MS);
  });
  document.addEventListener("focusout", () => {
    // From one field to another the focus is nowhere for a moment.
    setTimeout(() => {
      if (!isTextField(document.activeElement)) set(false);
    }, 50);
  });
  window.visualViewport?.addEventListener("resize", () => {
    if (!typing.get()) return;
    if (height() < full - KEYBOARD_MIN) {
      if (open) return;
      open = true;
      if (nativeReveal) return; // the phone is still moving the page: the later check is enough
      clearTimeout(timer);
      timer = window.setTimeout(check, 50);
    } else if (open) {
      // Android: «back» hides the keyboard but leaves the focus.
      open = false;
      (document.activeElement as HTMLElement | null)?.blur();
    }
  });
  // A tap past the field, or «done» on the keyboard, finishes typing.
  document.addEventListener("click", (e) => {
    if (typing.get() && !(e.target as Element).closest("input, textarea, label, button, a")) (document.activeElement as HTMLElement | null)?.blur();
  });
  document.addEventListener("keydown", (e) => {
    // A form takes Enter itself: without the focus it would not be sent.
    if (e.key === "Enter" && e.target instanceof HTMLInputElement && !e.target.form) e.target.blur();
  });
}
