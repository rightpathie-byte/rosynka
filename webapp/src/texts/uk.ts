// Mini App texts, Ukrainian. Wording: docs/04-flows.md.
export const uk = {
  "shop.name": "Rosynka",

  // Bottom navigation (S-HOME)
  "tab.home": "Головна",
  "tab.catalog": "Каталог",
  "tab.mia": "Мія",
  "tab.cart": "Кошик",
  "tab.profile": "Профіль",

  // Errors (§7)
  "err.generic": "Щось пішло не так. Спробуйте ще раз.",
  "err.retry": "Спробувати ще раз",
} as const;

export type TextKey = keyof typeof uk;
