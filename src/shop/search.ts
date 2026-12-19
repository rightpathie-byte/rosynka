// Product search (B-03, decision 34): the same code runs in the Mini App and on the server for Mia. Pure.
// The index is built once per catalog; a query then looks through the DIFFERENT words only, not through every text.
import { BADGES, CONCERNS, fromMask, inMask, SKIN_TYPES } from "../../shared/constants";
import { CONCERN_WORDS, SKIN_WORDS } from "../texts/search";
import { available, type StockLevel } from "./stock";

/** Lower case, no apostrophes («м'який» = «мякий»), everything but letters and digits → one space. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’ʼ`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export interface SearchTextInput {
  nameUk: string;
  nameEn: string;
  shortUk: string;
  shortEn: string;
  ingredients: readonly { name: string; name_en: string }[];
  keywords?: string;
}

/** products.search_text: what a product is found by besides its category and properties. */
export function searchText(p: SearchTextInput): string {
  const words = normalize([p.nameUk, p.nameEn, ...p.ingredients.flatMap((i) => [i.name, i.name_en]), p.keywords ?? "", p.shortUk, p.shortEn].join(" "));
  return [...new Set(words.split(" "))].join(" ");
}

/** What search needs to know about a product: the Worker's CatalogProduct and the Mini App's CardDto both fit. */
export interface Searchable {
  categoryId: string;
  nameUk: string;
  nameEn: string;
  searchText: string;
  skinTypes: number;
  concerns: number;
  badges: number;
  popularity: number;
  sort: number;
  visible?: boolean;
  variants: readonly StockLevel[];
}

/** Points for a word found in: name, category, skin type / concern, other text. */
const FIELD_POINTS = [100, 60, 50, 30] as const;
const EXACT = 1;
const PREFIX = 0.8;
const TYPO = 0.5;
/** Shorter words have no typo tolerance: too many neighbours. */
const MIN_TYPO_LENGTH = 4;
const MAX_TOKENS = 8;

export interface SearchIndex<P extends Searchable = Searchable> {
  products: readonly P[];
  /** word → points per product: [product, points, product, points, …] */
  words: ReadonlyMap<string, readonly number[]>;
}

export function buildIndex<P extends Searchable>({ categories, products }: { categories: readonly { id: string; nameUk: string; nameEn: string }[]; products: readonly P[] }): SearchIndex<P> {
  const categoryWords = new Map(categories.map((c) => [c.id, normalize(`${c.nameUk} ${c.nameEn}`)]));
  const words = new Map<string, number[]>();
  products.forEach((p, i) => {
    if (p.visible === false) return;
    const properties = [...fromMask(SKIN_TYPES, p.skinTypes).map((s) => SKIN_WORDS[s]), ...fromMask(CONCERNS, p.concerns).map((c) => CONCERN_WORDS[c])];
    // From the dearest field down: a word keeps its first, best points.
    [normalize(`${p.nameUk} ${p.nameEn}`), categoryWords.get(p.categoryId) ?? "", normalize(properties.join(" ")), p.searchText].forEach((text, field) => {
      for (const word of text.split(" ")) {
        if (!word) continue;
        const list = words.get(word);
        if (!list) words.set(word, [i, FIELD_POINTS[field]!]);
        else if (list[list.length - 2] !== i) list.push(i, FIELD_POINTS[field]!);
      }
    });
  });
  return { products, words };
}

/** Same word up to one missing, extra, different or swapped letter. */
export function isOneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

/** Best points of one query word per product. */
function matchToken(index: SearchIndex, token: string): Map<number, number> {
  const found = new Map<number, number>();
  const add = (list: readonly number[], quality: number) => {
    for (let k = 0; k < list.length; k += 2) {
      const points = list[k + 1]! * quality;
      if (points > (found.get(list[k]!) ?? 0)) found.set(list[k]!, points);
    }
  };
  for (const [word, list] of index.words) {
    if (word === token) add(list, EXACT);
    else if (token.length > 1 && word.startsWith(token)) add(list, PREFIX);
  }
  // Typos only for a word the shop does not know; never in numbers (SPF 30 is not SPF 50).
  if (found.size === 0 && token.length >= MIN_TYPO_LENGTH && !/\d/.test(token)) {
    for (const [word, list] of index.words) {
      if (isOneTypo(token, word) || (word.length > token.length + 1 && isOneTypo(token, word.slice(0, token.length)))) add(list, TYPO);
    }
  }
  return found;
}

export interface SearchOptions {
  inStockOnly?: boolean;
  limit?: number;
}

/** Visible products that match EVERY word of the query, the best first; bestsellers win a draw (SR-04). */
export function search<P extends Searchable>(index: SearchIndex<P>, query: string, { inStockOnly = false, limit = 50 }: SearchOptions = {}): P[] {
  const tokens = [...new Set(normalize(query).split(" "))].filter(Boolean).slice(0, MAX_TOKENS);
  if (tokens.length === 0) return [];
  let scores = matchToken(index, tokens[0]!);
  for (const token of tokens.slice(1)) {
    const found = matchToken(index, token);
    scores = new Map([...scores].flatMap(([i, points]) => (found.has(i) ? [[i, points + found.get(i)!] as const] : [])));
  }
  return [...scores]
    .map(([i, points]) => ({ p: index.products[i]!, points, hit: inMask(BADGES, index.products[i]!.badges, "hit") ? 1 : 0 }))
    .filter(({ p }) => !inStockOnly || p.variants.some((v) => available(v) > 0))
    .sort((a, b) => b.points - a.points || b.hit - a.hit || b.p.popularity - a.p.popularity || a.p.sort - b.p.sort)
    .slice(0, limit)
    .map(({ p }) => p);
}
