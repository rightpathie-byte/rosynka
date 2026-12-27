// Banner carousel (05-design §4): swipe, dots, the next one by itself every 5 s (never with reduced motion).
import { useEffect, useRef, useState } from "react";
import type { BannerDto } from "../../../shared/types";
import { local } from "../lib/format";
import { calm } from "../lib/motion";
import { go, replace } from "../lib/nav";
import { useT } from "../texts";
import { Photo } from "./Photo";
import { tabOf } from "./TabBar";

const NEXT_MS = 5000;
/** The photos of the banners behind the first one wait: on a slow network they would hold back what is on the screen. */
const REST_MS = 2500;
let rest = false;

/** Links of banners are routes of the app; «/ai» is the old name of Mia's tab. */
const open = (link: string) => {
  const to = link === "/ai" ? "/mia" : link;
  (tabOf(to) ? replace : go)(to);
};

export function Banners({ banners }: { banners: readonly BannerDto[] }) {
  const t = useT();
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const held = useRef(false);
  const [all, setAll] = useState(rest);
  const loadAll = () => setAll((rest = true));
  useEffect(() => {
    if (rest) return;
    const timer = setTimeout(loadAll, REST_MS);
    return () => clearTimeout(timer);
  }, []);
  const show = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: calm() ? "auto" : "smooth" });
  useEffect(() => {
    if (banners.length < 2 || calm()) return;
    const timer = setTimeout(() => !held.current && !document.hidden && show((at + 1) % banners.length), NEXT_MS);
    return () => clearTimeout(timer);
  }, [at, banners.length]);
  if (banners.length === 0) return null;
  return (
    <section>
      <div
        ref={strip}
        className="no-bar flex snap-x snap-mandatory overflow-x-auto rounded-lg"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onPointerDown={() => {
          held.current = true;
          loadAll();
        }}
        onPointerUp={() => (held.current = false)}
      >
        {banners.map((b, i) => (
          <button key={b.id} type="button" onClick={() => open(b.link)} className="relative aspect-[2/1] w-full shrink-0 snap-center overflow-hidden rounded-lg text-left">
            <Photo src={i === 0 || all ? b.image : null} width={800} wide={1600} category={{ icon: "", tint: `c${(i % 6) + 1}` }} eager={i === 0} iconSize={56} className="size-full" />
            {/* The words stand on the app's own color: they are read on any photo and on the pad alike. */}
            <span className="t-h3 absolute inset-x-0 bottom-0 bg-surface/85 px-4 py-2.5">{local(b, "title", t.lang)}</span>
          </button>
        ))}
      </div>
      {banners.length > 1 && (
        <div className="-mt-1.5 -mb-2.5 flex justify-center">
          {banners.map((b, i) => (
            <button key={b.id} type="button" aria-label={local(b, "title", t.lang)} aria-current={i === at} onClick={() => (loadAll(), show(i))} className="flex h-11 items-center px-2">
              <span className={`h-1.5 rounded-full ${i === at ? "w-[18px] bg-accent" : "w-1.5 bg-border"}`} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
