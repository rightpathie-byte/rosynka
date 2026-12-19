import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { watchKeyboard } from "./lib/keyboard";
import { routeFromHash, routeFromStart } from "./lib/launch";
import { initTelegram, startParam, telegramReady } from "./lib/telegram";
import { getLang } from "./texts";
import { applyTelegramTheme } from "./theme/applyTelegramTheme";

// telegram-web-app.js has already read its launch params from the hash; leave only our route there.
history.replaceState(null, "", `${location.pathname}${location.search}#${routeFromStart(startParam()) ?? routeFromHash(location.hash)}`);
document.documentElement.lang = getLang();
initTelegram(applyTelegramTheme);
watchKeyboard();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
// Two frames: the first one draws the app, after it Telegram may take its placeholder away.
requestAnimationFrame(() => requestAnimationFrame(telegramReady));
