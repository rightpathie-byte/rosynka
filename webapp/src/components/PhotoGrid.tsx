// Photos of a product, 3×2 (F-A3): hold and drag to change the order; a tap asks what to do with one.
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_PHOTOS } from "../../../shared/constants";
import { codeOf, showError } from "../lib/errors";
import { ask } from "../lib/dialog";
import { PhotoError, uploadPhoto } from "../lib/image";
import { move } from "../lib/productForm";
import { haptic } from "../lib/telegram";
import { toast } from "../lib/toast";
import { useT } from "../texts";
import { Photo } from "./Photo";

/** Shorter is a tap, movement before it is a scroll of the page. */
const HOLD_MS = 220;

interface Props {
  images: string[];
  /** A function of the latest list: an upload ends long after it began. */
  onChange: (next: (now: string[]) => string[]) => void;
  uploads: boolean;
  onBusy: (busy: boolean) => void;
  /** One wide photo instead of six tall ones. */
  wide?: boolean;
  hint?: string;
}

export function PhotoGrid({ images, onChange, uploads, onBusy, wide = false, hint }: Props) {
  const t = useT();
  const max = wide ? 1 : MAX_PHOTOS;
  const shape = wide ? "aspect-[2/1]" : "aspect-[4/5]";
  const grid = useRef<HTMLUListElement>(null);
  const file = useRef<HTMLInputElement>(null);
  /** Percent of the photo on its way. */
  const [percent, setPercent] = useState<number | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const drag = useRef<{ src: string; on: boolean; end: () => void } | null>(null);

  // While a photo is held the page must not scroll; React's own listener can't stop it.
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const stop = (e: TouchEvent) => drag.current?.on && e.preventDefault();
    el.addEventListener("touchmove", stop, { passive: false });
    return () => {
      el.removeEventListener("touchmove", stop);
      drag.current?.end();
    };
  }, []);

  /** Listens on the window: the tile moves in the page while it is dragged, and the finger may leave the grid. */
  const press = (src: string, x: number, y: number) => {
    drag.current?.end();
    const events = new AbortController();
    const end = () => {
      clearTimeout(timer);
      events.abort();
      setDragged(null);
      // The click that follows the release still sees that it was a drag.
      setTimeout(() => drag.current === held && (drag.current = null));
    };
    const timer = window.setTimeout(() => {
      held.on = true;
      haptic.medium();
      setDragged(src);
    }, HOLD_MS);
    const held = { src, on: false, end };
    drag.current = held;
    const { signal } = events;
    window.addEventListener("pointermove", (e) => (held.on ? over(e.clientX, e.clientY) : Math.hypot(e.clientX - x, e.clientY - y) > 8 && end()), { signal });
    window.addEventListener("pointerup", end, { signal });
    window.addEventListener("pointercancel", end, { signal });
  };

  const over = (x: number, y: number) => {
    const d = drag.current;
    if (!d?.on) return;
    const tile = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-photo]");
    const to = tile?.dataset.photo;
    if (!to || to === d.src) return;
    haptic.select();
    onChange((now) => move(now, now.indexOf(d.src), now.indexOf(to)));
  };

  const choose = async (src: string, first: boolean) => {
    if (drag.current?.on) return;
    const a = await ask({ title: t("adm.prod.photos"), ok: t("adm.prod.photo.remove"), danger: true, ...(first ? {} : { other: t("adm.prod.photo.main") }) });
    if (a === "ok") onChange((now) => now.filter((s) => s !== src));
    if (a === "other") onChange((now) => move(now, now.indexOf(src), 0));
  };

  const add = async (files: File[]) => {
    onBusy(true);
    try {
      for (const f of files.slice(0, max - images.length)) {
        setPercent(0);
        const src = await uploadPhoto(f, setPercent);
        onChange((now) => (now.length < max ? [...now, src] : now));
      }
    } catch (e) {
      if (e instanceof PhotoError) {
        haptic.error();
        toast(t(e.why === "big" ? "adm.prod.photo.big" : "adm.prod.photo.bad"), "error");
      } else if (codeOf(e) === "DEMO_LIMIT") toast(t("adm.prod.photo.limit"), "error");
      else showError(e);
    } finally {
      setPercent(null);
      onBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <ul ref={grid} className={`grid gap-2 select-none ${wide ? "" : "grid-cols-3"}`}>
        {images.map((src, i) => (
          <li key={src} data-photo={src} className={`transition-transform ${dragged === src ? "z-10 scale-105 opacity-80" : ""}`}>
            <button
              type="button"
              aria-label={t("adm.prod.photo.n", { n: i + 1 })}
              className="block w-full overflow-hidden rounded-md [-webkit-touch-callout:none]"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => press(src, e.clientX, e.clientY)}
              onClick={() => void choose(src, i === 0)}
            >
              <Photo src={src} width={400} className={`pointer-events-none ${shape}`} />
            </button>
          </li>
        ))}
        {percent !== null && (
          <li role="status" className={`t-caption flex ${shape} items-center justify-center rounded-md bg-surface-2 p-2 text-center text-text-2`}>
            {t("adm.prod.photo.uploading", { p: percent })}
          </li>
        )}
        {uploads && percent === null && images.length < max && (
          <li>
            <button type="button" aria-label={t("adm.prod.photo.add")} className={`flex ${shape} w-full items-center justify-center rounded-md border border-dashed border-border text-accent`} onClick={() => file.current?.click()}>
              <Plus size={28} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </li>
        )}
      </ul>
      <p className="t-caption text-text-2">{uploads ? (hint ?? t("adm.prod.photos.hint")) : t("adm.prod.photos.off")}</p>
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple={!wide}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          // The same file can be chosen again.
          e.target.value = "";
          if (files.length > 0) void add(files);
        }}
      />
    </div>
  );
}
