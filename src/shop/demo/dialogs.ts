// Examples of chats with Mia and of questions she did not know (D-02). Read only, never written to D1. Pure.
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../core/time";
import type { AdminDialog, Product } from "../../data/types";
import type { AiMessageRow } from "../../db/repos/mia";
import { SYNTHETIC } from "./synthetic";

interface Example {
  name: string;
  lang: "uk" | "en";
  /** Before «now» of the demo day. */
  ago: number;
  handed?: boolean;
  /** [who, text, product ids]. */
  messages: [AiMessageRow["role"], string, string[]?][];
}

const EXAMPLES: readonly Example[] = [
  {
    name: "Ірина Бойко",
    lang: "uk",
    ago: 9 * HOUR_MS,
    messages: [
      ["user", "Шкіра суха, взимку лущиться. Що порадите?"],
      ["assistant", "Для сухої шкіри взимку найважливіші м'яке очищення й живлення. Вмивайтеся кремом-гелем, на вологу шкіру наносьте сироватку, а зверху — крем з керамідами.", ["p_soft", "p_hyaluronic", "p_barrier"]],
      ["user", "А вранці той самий крем?"],
      ["assistant", "Так, крем підходить і на ранок. Після нього додайте захист від сонця — навіть узимку.", ["p_daily"]],
    ],
  },
  {
    name: "Andriy Moroz",
    lang: "en",
    ago: DAY_MS + 14 * HOUR_MS,
    messages: [
      ["user", "I have oily skin. Which sunscreen won't make it shine?"],
      ["assistant", "Go for a gel texture with a matte finish: it feels light and keeps shine down during the day.", ["p_mattesun"]],
    ],
  },
  {
    name: "Катерина Савченко",
    lang: "uk",
    ago: 2 * DAY_MS + 8 * HOUR_MS,
    handed: true,
    messages: [
      ["user", "Хочу зібрати подарунки для колег, 12 однакових наборів. Можна?"],
      ["assistant", "Для такого замовлення краще покликати менеджера: він перевірить кількість і підкаже терміни."],
      ["manager", "Добрий день! Так, зберемо. Напишіть, будь ласка, до якої дати потрібно."],
      ["user", "До п'ятниці, дякую!"],
    ],
  },
];

const UNKNOWN: readonly [string, string, number, number][] = [
  ["hair", "Чи є у вас догляд для волосся?", 4, 11 * HOUR_MS],
  ["wrap", "Можна замовити подарункове пакування?", 2, DAY_MS],
];

type Shop = { id: string };

/** `start` — when the demo day began. */
export function demoDialogs(shop: Shop, start: number): AdminDialog[] {
  return EXAMPLES.map((e, i) => {
    const at = start - e.ago;
    return {
      id: `${SYNTHETIC}d${i + 1}`,
      tenantId: shop.id,
      customerId: `${SYNTHETIC}cd${i + 1}`,
      status: "ai",
      context: null,
      unknownCount: 0,
      handoverAt: e.handed ? at : null,
      managerTgId: null,
      lastAt: at,
      createdAt: at - e.messages.length * MINUTE_MS,
      customerName: e.name,
      lastText: e.messages.at(-1)![1],
    };
  });
}

/** null = there is no such example. A product that is gone from the catalog is left out. */
export function demoMessages(shop: Shop, dialogId: string, start: number, products: readonly Pick<Product, "id" | "variants">[]): { lang: "uk" | "en"; messages: AiMessageRow[] } | null {
  const i = Number(dialogId.slice(`${SYNTHETIC}d`.length)) - 1;
  const e = EXAMPLES[i];
  if (!e) return null;
  return {
    lang: e.lang,
    messages: e.messages.map(([role, text, ids], n) => {
      const picks = (ids ?? []).flatMap((productId) => {
        const v = products.find((p) => p.id === productId)?.variants[0];
        return v ? [{ productId, variantId: v.id }] : [];
      });
      return { id: `${dialogId}_${n}`, tenantId: shop.id, dialogId, role, text, productIds: picks.length > 0 ? JSON.stringify(picks) : null, channel: "app", tgMessageId: null, createdAt: start - e.ago - (e.messages.length - 1 - n) * MINUTE_MS };
    }),
  };
}

export const demoUnknown = (start: number): { key: string; sample: string; count: number; lastAt: number }[] =>
  UNKNOWN.map(([key, sample, count, ago]) => ({ key: `${SYNTHETIC}u_${key}`, sample, count, lastAt: start - ago }));
