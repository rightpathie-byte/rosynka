// Bot texts, Ukrainian. Keys and wording: docs/04-flows.md (MSG-START.text → "msg.start.text");
// BotFather texts: docs/03-brand.md §1. HTML parse mode: **bold** in the docs → <b>, _italic_ → <i>.

export const uk = {
  // Commands (04-flows §1)
  "cmd.start": "Почати",
  "menu.button": "Магазин",

  // MSG-START (F-B1)
  "msg.start.text":
    "Привіт, {first_name}! Це <b>Rosynka</b> — догляд за шкірою в Telegram 💧\nОберіть засоби самі або запитайте Мію, нашу AI-консультантку: вона підбере догляд під вашу шкіру за хвилину.",
  "msg.start.demo": "<i>Це демо-магазин: оплата тестова, гроші не списуються. Спробуйте купити, поставити питання Мії й зазирнути в адмінку.</i>",
  "msg.start.shop": "🛍 Відкрити магазин",

  // GET /pay/return (08-payments)
  "pay.return.title": "Перевіряємо оплату",
  "pay.return.text": "Поверніться в Telegram",
  "pay.return.button": "Відкрити Telegram",

  // BotFather (03-brand §1)
  "bot.name": "Rosynka — догляд за шкірою",
  "bot.about": "Догляд за шкірою в Telegram: каталог, AI-консультантка Мія, оплата й доставка Новою поштою.",
  "bot.description":
    "Підберемо догляд під вашу шкіру за хвилину. Запитайте Мію — AI-консультантку, яка знає кожен засіб у каталозі, — або оберіть самі. Оплата карткою чи при отриманні, доставка Новою поштою, статус замовлення — прямо в чаті. Це демо-магазин: оплата тестова, гроші не списуються.",
} as const;

export type TextKey = keyof typeof uk;
