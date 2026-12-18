// Bot texts, English. Same keys as uk.ts (checked by the type and by TX-01).
import type { TextKey } from "./uk";

export const en: Record<TextKey, string> = {
  "cmd.start": "Start",
  "menu.button": "Shop",

  "msg.start.text":
    "Hi, {first_name}! This is <b>Rosynka</b> — skincare right in Telegram 💧\nBrowse on your own or ask Mia, our AI advisor: she'll match skincare to your skin in a minute.",
  "msg.start.demo": "<i>This is a demo shop: payments are test-only, no money is charged. Try buying, asking Mia and opening the admin panel.</i>",
  "msg.start.shop": "🛍 Open the shop",

  "pay.return.title": "Checking your payment",
  "pay.return.text": "Return to Telegram",
  "pay.return.button": "Open Telegram",

  "bot.name": "Rosynka — skincare",
  "bot.about": "Skincare shop in Telegram: catalog, AI advisor Mia, online payment and Nova Poshta delivery.",
  "bot.description":
    "We'll match skincare to your skin in a minute. Ask Mia, an AI advisor who knows every product in the catalog, or browse on your own. Pay by card or on delivery, Nova Poshta shipping, order updates right in this chat. This is a demo shop: payments are test-only, no money is charged.",
};
