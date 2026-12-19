// The on-screen keyboard leaves half of the screen: while somebody types, the navigation and the bottom buttons give
// their place to the field, and the field comes into view (05-design §3).
import { calm } from "./motion";
import { createStore } from "./store";

/** A text field has the focus on a device with an on-screen keyboard. */
export const typing = createStore(false);

/** The keyboard takes at least this much. */
const KEYBOARD_MIN = 150;
/** Nobody told us that the page was resized: look at the field anyway. */
const SETTLE_MS = 600;
/** Twice as fast as the browser's own smooth scrolling. */
const SCROLL_MS = 150;

const NOT_TYPED = ["button", "checkbox", "radio", "range", "submit", "file"];

export function isTextField(el: unknown): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TYPED.includes(el.type));
}

/**
 * The page jumps at once, inside the tap itself, so the phone measures the field where it will stay and does not move
 * the page on its own. Then, before anything is drawn, the content starts from its old place and glides to the new one.
 */
function glide(by: number): void {
  const from = window.scrollY;
  window.scrollTo(0, from + by);
  const moved = window.scrollY - from;
  if (calm() || moved === 0) return;
  requestAnimationFrame(() => {
    document.querySelector("main")?.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: SCROLL_MS, easing: "cubic-bezier(.2,.8,.2,1)" });
  });
}

const isPicker = (el: Element) => el.getAttribute("role") === "combobox";
/** Where the top of the screen ends for a field: its label and Telegram's header are above (index.css). */
const edge = (el: Element) => parseFloat(getComputedStyle(el).scrollMarginTop) || 0;

/**
 * At the moment of the tap the field goes to a place near the top, where no keyboard reaches: the phone has no reason
 * to move the page itself, and there is one movement instead of two. A field with suggestions stands higher, so that
 * the list below it is seen. A field that is there already does not move.
 */
function place(el: Element): void {
  const { top } = el.getBoundingClientRect();
  const min = edge(el);
  if (top >= min && top <= min + (isPicker(el) ? 40 : 160)) return;
  glide(top - min - (isPicker(el) ? 0 : 60));
}

/** The keyboard is up: is the field really seen? Usually yes, and nothing happens. */
function check(): void {
  const el = document.activeElement;
  if (!isTextField(el)) return;
  if (el.closest("[role=dialog]")) return el.scrollIntoView({ block: "nearest" });
  const { top, bottom } = el.getBoundingClientRect();
  const height = window.visualViewport?.height ?? window.innerHeight;
  if (top < edge(el) - 30 || bottom > height - 8 || (isPicker(el) && top > height * 0.4)) place(el);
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
    typing.set(on);
    document.documentElement.toggleAttribute("data-typing", on);
  };

  document.addEventListener("focusin", (e) => {
    if (!isTextField(e.target)) return;
    if (!typing.get()) {
      full = height();
      open = false;
    }
    set(true);
    if (!e.target.closest("[role=dialog]")) place(e.target);
    clearTimeout(timer);
    timer = window.setTimeout(check, SETTLE_MS);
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
