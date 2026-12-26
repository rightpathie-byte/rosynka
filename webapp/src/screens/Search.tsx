// S-SEARCH (B-04): the same search as the server's (shop/search.ts), on the phone, at every letter.
import { Search as SearchIcon, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef } from "react";
import { search } from "../../../src/shop/search";
import { useCatalog, useSearchIndex } from "../api/queries";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { ProductGrid } from "../components/ProductCard";
import { Screen } from "../components/Screen";
import { Empty, GridSkeleton, Load } from "../components/States";
import { askMia } from "../lib/nav";
import { createStore } from "../lib/store";
import { useT } from "../texts";

const RECENT_KEY = "rosynka.searches";
const RECENT_MAX = 6;

const queryStore = createStore("");
export const clearSearch = () => queryStore.set("");

function readRecent(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
const recentStore = createStore(readRecent());
function remember(q: string): void {
  const word = q.trim().slice(0, 60);
  if (word.length < 2) return;
  recentStore.set((now) => [word, ...now.filter((x) => x.toLowerCase() !== word.toLowerCase())].slice(0, RECENT_MAX));
  save();
}
function save(): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recentStore.get()));
  } catch {
    /* private mode: the list lives until the app is closed */
  }
}

export function Search() {
  const t = useT();
  const q = queryStore.use();
  const recent = recentStore.use();
  const late = useDeferredValue(q);
  const catalog = useCatalog();
  const index = useSearchIndex(catalog.data);
  const found = useMemo(() => (index ? search(index, late) : []), [index, late]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (queryStore.get() === "") input.current?.focus();
    // What was looked for is remembered when the screen is left.
    return () => remember(queryStore.get());
  }, []);
  const word = late.trim();
  return (
    <Screen>
      <label className="flex h-12 items-center gap-2.5 rounded-md border border-border bg-surface pl-4 focus-within:border-accent">
        <SearchIcon size={18} strokeWidth={1.75} className="text-text-2" aria-hidden="true" />
        <input
          ref={input}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          maxLength={60}
          aria-label={t("home.search")}
          placeholder={t("home.search")}
          className="t-input h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-2"
          value={q}
          onChange={(e) => queryStore.set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            remember(q);
            e.currentTarget.blur();
          }}
        />
        {q && (
          <button
            type="button"
            aria-label={t("search.clear")}
            className="flex size-12 items-center justify-center text-text-2"
            onClick={() => {
              remember(q);
              queryStore.set("");
              input.current?.focus();
            }}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </label>
      <div className="mt-5">
        {word === "" ? (
          <div className="flex flex-col gap-5">
            {recent.length > 0 && (
              <section>
                <header className="mb-2 flex items-baseline justify-between">
                  <h2 className="t-strong">{t("search.recent")}</h2>
                  <button
                    type="button"
                    className="t-small -my-2 py-2 text-text-2"
                    onClick={() => {
                      recentStore.set([]);
                      save();
                    }}
                  >
                    {t("search.clear")}
                  </button>
                </header>
                <Words words={recent} />
              </section>
            )}
            <section>
              <h2 className="t-strong mb-2">{t("search.popular")}</h2>
              <Words words={[t("search.popular.1"), t("search.popular.2"), t("search.popular.3")]} />
            </section>
          </div>
        ) : (
          <Load query={catalog} skeleton={<GridSkeleton />}>
            {({ categories }) =>
              found.length > 0 ? (
                <>
                  <p className="t-small mb-3 text-text-2" aria-live="polite">
                    {t("search.found", { n: found.length })}
                  </p>
                  <ProductGrid products={found} categories={categories} />
                </>
              ) : (
                <Empty title={t("search.empty", { q: word })} text={t("search.empty.hint")}>
                  <Button small onClick={() => askMia({ question: t("mia.looking", { q: word }) })}>
                    {t("mia.ask")}
                  </Button>
                </Empty>
              )
            }
          </Load>
        )}
      </div>
    </Screen>
  );
}

function Words({ words }: { words: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {words.map((w) => (
        <Chip key={w} onClick={() => queryStore.set(w)}>
          {w}
        </Chip>
      ))}
    </div>
  );
}
