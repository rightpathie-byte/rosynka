import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { request } from "./api/client";
import { prefetchShop } from "./api/queries";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { watchKeyboard } from "./lib/keyboard";
import { isOutside, routeFromHash, routeFromStart } from "./lib/launch";
import { initTelegram, startParam, telegramReady, tg } from "./lib/telegram";
import { Outside } from "./screens/Outside";
import { getLang } from "./texts";
import { applyTelegramTheme } from "./theme/applyTelegramTheme";

const outside = isOutside(tg?.initData, location.hash);
// «/?b=<id>»: opened from the button of a broadcast; its report counts the visit (F-A8).
// telegram-web-app.js has already read its launch params from the hash; leave only our route there.
const broadcast = new URLSearchParams(location.search).get("b");
history.replaceState(null, "", `${location.pathname}#${routeFromStart(startParam()) ?? routeFromHash(location.hash)}`);
document.documentElement.lang = getLang();
initTelegram(applyTelegramTheme);
if (!outside) {
  watchKeyboard();
  void prefetchShop();
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>{outside ? <Outside /> : <App />}</ErrorBoundary>
  </StrictMode>,
);
if (tg && broadcast && /^[\w-]{36}$/.test(broadcast)) void request("POST", `/broadcasts/${broadcast}/click`).catch(() => undefined);
// Two frames: the first one draws the app, after it Telegram may take its placeholder away.
requestAnimationFrame(() => requestAnimationFrame(telegramReady));
