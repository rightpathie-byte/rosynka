// Words people type for a skin type or a concern, uk and en (SR-02). Matched by shop/search.ts, never shown.
import type { Concern, SkinType } from "../../shared/types";

export const SKIN_WORDS: Record<SkinType, string> = {
  dry: "суха шкіра dry skin",
  normal: "нормальна шкіра normal skin",
  combination: "комбінована шкіра combination skin",
  oily: "жирна шкіра oily skin",
  sensitive: "чутлива реактивна подразнена шкіра sensitive reactive irritated sensitized skin",
};

export const CONCERN_WORDS: Record<Concern, string> = {
  dehydration: "зневоднення зневоднена зволоження dehydration dehydrated hydration",
  dryness: "сухість лущення стягнутість dryness flaking tightness",
  redness: "почервоніння подразнення redness irritation",
  breakouts: "висипання прищі акне breakouts acne pimples",
  pores: "розширені пори enlarged pores",
  dullness: "тьмяність сяйво dullness glow",
  pigmentation: "пігментація плями pigmentation dark spots",
  wrinkles: "зморшки wrinkles anti-age",
  puffiness: "набряки під очима puffiness eyes",
};
