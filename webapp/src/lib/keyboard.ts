// The on-screen keyboard leaves half of the screen: while somebody types, the navigation and the bottom buttons give
// their place to the field, and the field comes into view (05-design §3).
import { createStore } from "./store";

/** A text field has the focus on a device with an on-screen keyboard. */
export const typing = createStore(false);

/** The keyboard takes at least this much. */
const KEYBOARD_MIN = 150;
/** It rises for about 300 ms, and the page is resized somewhere on the way. */
const SETTLE_MS = 350;

const NOT_TYPED = ["button", "checkbox", "radio", "range", "submit", "file"];

export function isTextField(el: unknown): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TYPED.includes(el.type));
}

/** A field with suggestions goes to the top, so that the list below it is seen; any other one — to the middle. */
function reveal(): void {
  const el = document.activeElement;
  if (isTextField(el)) el.scrollIntoView({ block: el.getAttribute("role") === "combobox" ? "start" : "center", behavior: "smooth" });
}

export function watchKeyboard(): void {
  // With a mouse there is no keyboard on the screen, and nothing has to move.
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  const height = () => window.visualViewport?.height ?? window.innerHeight;
  let full = 0;
  let open = false;
  let timer = 0;
  const set = (on: boolean) => {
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
    clearTimeout(timer);
    timer = window.setTimeout(reveal, SETTLE_MS);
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
      timer = window.setTimeout(reveal, 100);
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
