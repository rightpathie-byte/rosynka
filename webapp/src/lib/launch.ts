// Pure helpers for starting inside Telegram (no window access: unit-tested in tests/webapp.test.ts).

/**
 * Route from location.hash. Telegram appends its launch params to the hash: «#tgWebAppData=…» when the URL had
 * no hash, «#/my?tgWebAppData=…» (or «&tgWebAppData=…») when it had one. Those are not routes.
 */
export function routeFromHash(hash: string): string {
  const raw = hash.replace(/^#/, "");
  if (!raw.startsWith("/")) return "/";
  const path = raw.split(/[?&]tgWebApp/)[0]!.split("?")[0]!;
  return path || "/";
}

/**
 * The page was opened in a plain browser. Telegram's launch params in the hash without initData mean that Telegram's
 * script has not loaded: the visitor is in Telegram, and only has to open the shop again.
 */
export const isOutside = (initData: string | undefined, hash: string): boolean => !initData && !hash.includes("tgWebAppData=");

/** `?startapp=` (04-flows §1) → route; null = nothing we know. */
export function routeFromStart(param: string | null): string | null {
  if (param === "cart") return "/cart";
  if (param === "ai") return "/mia";
  const m = /^([pco])_([\w:-]{1,96})$/.exec(param ?? "");
  if (!m) return null;
  return `${{ p: "/product/", c: "/catalog/", o: "/orders/" }[m[1] as "p" | "c" | "o"]}${encodeURIComponent(m[2]!)}`;
}

/**
 * Where a `tel:` link opens. Telegram for iPhone dials only a link to a new window; a plain one stays inside the Mini App
 * and does nothing. Android is the other way round: a new window may end up as an empty page.
 */
export const callTarget = (platform: string | undefined): "_blank" | undefined => (platform === "ios" ? "_blank" : undefined);

export interface MainButtonState {
  text: string;
  visible: boolean;
  active: boolean;
  progress: boolean;
}

export interface MainButtonParams {
  text?: string;
  is_visible: boolean;
  is_active: boolean;
  color?: string;
  text_color?: string;
}

export interface ButtonColors {
  ctaBg: string;
  ctaText: string;
  /** The native button does not grey out by itself when inactive: these colors show it. */
  idleBg: string;
  idleText: string;
}

/** setParams() payload. Telegram throws on an empty text, so text is sent only when there is one. */
export function mainButtonParams(state: MainButtonState, chrome: ButtonColors | null): MainButtonParams {
  const active = state.active && !state.progress;
  const p: MainButtonParams = { is_visible: state.visible, is_active: active };
  if (state.text.trim()) p.text = state.text;
  if (chrome) {
    const idle = !state.active && !state.progress;
    p.color = idle ? chrome.idleBg : chrome.ctaBg;
    p.text_color = idle ? chrome.idleText : chrome.ctaText;
  }
  return p;
}

/** The part of Telegram's MainButton that applyMainButton uses. */
export interface BottomButtonLike {
  isProgressVisible: boolean;
  setParams(p: MainButtonParams): unknown;
  showProgress(leaveActive?: boolean): unknown;
  hideProgress(): unknown;
}

/**
 * Applies a state to the native button. Progress first, params last: Telegram's hideProgress() turns the
 * button back on, which would make an inactive button tappable.
 */
export function applyMainButton(mb: BottomButtonLike, state: MainButtonState, chrome: ButtonColors | null): void {
  if (state.progress) mb.showProgress(false);
  else if (mb.isProgressVisible) mb.hideProgress();
  mb.setParams(mainButtonParams(state, chrome));
}
