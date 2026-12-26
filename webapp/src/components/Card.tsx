// A group of fields or facts with a title.
import type { ReactNode } from "react";

export function Card({ title, note, children }: { title?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      {title && (
        <header className="flex items-baseline justify-between gap-3">
          <h2 className="t-h3">{title}</h2>
          {note && <span className="t-caption text-text-2">{note}</span>}
        </header>
      )}
      {children}
    </section>
  );
}
