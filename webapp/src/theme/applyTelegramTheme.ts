// Puts Telegram's light/dark mode on <html> and paints Telegram's own header, bottom bar and buttons in our tokens.
import { colorScheme, paintTelegramChrome } from "../lib/telegram";

/** A resolved CSS custom property as #rrggbb (Telegram takes only hex). */
function tokenHex(name: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const rgb = getComputedStyle(probe).color; // "rgb(r, g, b)"
  probe.remove();
  const parts = rgb.match(/\d+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
  return `#${parts.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

/** Runs at start and on every themeChanged event. */
export function applyTelegramTheme(): void {
  document.documentElement.dataset.mode = colorScheme();
  paintTelegramChrome({
    bg: tokenHex("--bg"),
    surface: tokenHex("--surface"),
    text: tokenHex("--text"),
    ctaBg: tokenHex("--accent"),
    ctaText: tokenHex("--on-accent"),
    idleBg: tokenHex("--surface-2"),
    idleText: tokenHex("--text-2"),
  });
}
