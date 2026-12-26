// Which articles of the knowledge base a question is about (07-ai §3.4). Pure and cheap: no regular expression runs
// over the articles, only lower case and indexOf — the Worker has 10 ms for everything.
import type { KbSection, Lang } from "../../shared/constants";
import type { KbArticle } from "../data/types";
import { SAME_WORDS } from "../texts/search";

/** Said in every question, whatever it is about. */
const COMMON = new Set(
  "шкіра шкіри шкірі шкіру шкірою обличчя обличчі мене мені моя моєї моїй маю дуже який яка яке які якщо коли треба потрібно можна можете порадьте порадите підкажіть допоможіть допоможе робити зробити хочу щось після через також тому цього догляд догляду щодня почав почала почну роки років skin face have what which when should could would need help with please want from that this about does your very there good best recommend".split(" "),
);
const MAX_WORDS = 24;
/** A word in the title says more than one in the text. */
const IN_TITLE = 3;
/** The words before the question matter less than the question. */
const EARLIER = 0.4;
/** Less than one rare word of a title is a coincidence. */
const ENOUGH = 2.5;
/** An article far behind the best one is only noise. */
const NEAR_BEST = 0.4;

const flat = (s: string): string => s.toLowerCase().replaceAll("'", "").replaceAll("’", "").replaceAll("ʼ", "");
/** The part of a word its endings do not touch: «прищами» → «прищ», «почервоніння» → «почервон». */
const stem = (w: string): string => (w.length <= 4 ? w : w.slice(0, Math.max(4, w.length - (w.length > 7 ? 4 : w.length > 5 ? 2 : 1))));

const words = (text: string): string[] =>
  flat(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !COMMON.has(w))
    .slice(0, MAX_WORDS);
/** A short beginning is the whole word («син» is not «синці»). */
const same = (w: string): string[] => SAME_WORDS.filter(([start]) => (start.length < 4 ? w.startsWith(start) && w.length <= start.length + 2 : w.startsWith(start))).map(([, word]) => word);
const stems = (text: string): string[] => [...new Set(words(text).flatMap((w) => [w, ...same(w)]).map(stem))];

const isLetter = (c: string | undefined): boolean => c !== undefined && c.toLowerCase() !== c.toUpperCase();
/** Does some word of the text begin with this? */
function has(text: string, start: string): boolean {
  for (let i = text.indexOf(start); i >= 0; i = text.indexOf(start, i + 1)) if (!isLetter(text[i - 1])) return true;
  return false;
}

export interface Lookup {
  /** The customer's words now. */
  text: string;
  /** What they said just before: «а що ще?» has no subject of its own. */
  before?: string;
  section?: KbSection;
  max: number;
}

/** The best articles for the words, the best first; [] = nothing is really about them. */
export function articlesFor(kb: readonly KbArticle[], lang: Lang, { text, before = "", section, max }: Lookup): KbArticle[] {
  const en = lang === "en";
  const pages = kb.map((a) => ({ a, title: flat((en && a.titleEn) || a.titleUk), body: flat((en && a.bodyEn) || a.bodyUk), points: a.section === section ? 4 : 0 }));
  const now = stems(text);
  for (const [list, share] of [[now, 1], [stems(before).filter((w) => !now.includes(w)), EARLIER]] as const) {
    for (const w of list) {
      const found = pages.map((p) => (has(p.title, w) ? IN_TITLE : has(p.body, w) ? 1 : 0));
      const many = found.filter(Boolean).length;
      // A word that is in every article tells nothing about any of them.
      const rare = many === 0 ? 0 : Math.log((pages.length + 1) / many);
      // What the title is about counts even if every other article mentions it.
      pages.forEach((p, i) => void (p.points += found[i]! * (found[i] === IN_TITLE ? Math.max(1, rare) : rare) * share));
    }
  }
  const best = Math.max(0, ...pages.map((p) => p.points));
  const enough = section ? 0 : Math.max(ENOUGH, best * NEAR_BEST);
  return pages.filter((p) => p.points > enough).sort((x, y) => y.points - x.points).slice(0, max).map((p) => p.a);
}

/** What the model gets of an article. */
export const asArticle = (a: KbArticle, lang: Lang) => ({ title: (lang === "en" && a.titleEn) || a.titleUk, text: (lang === "en" && a.bodyEn) || a.bodyUk });
