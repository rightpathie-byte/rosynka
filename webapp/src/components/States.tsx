// Loading, empty and failed (05-design §6).
import { CircleAlert, Droplet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ERROR_TEXT, codeOf } from "../lib/errors";
import { replace } from "../lib/nav";
import { useT } from "../texts";
import { Button } from "./Button";
import { GRID } from "./ProductCard";

export const Bone = ({ className }: { className: string }) => <div className={`bone ${className}`} />;

export function GridSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className={GRID}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="rounded-lg bg-surface p-2">
          <Bone className="aspect-square rounded-sm" />
          <Bone className="mt-3 h-3 w-5/6 rounded-sm" />
          <Bone className="mt-2 mb-3 h-4 w-1/2 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function RowsSkeleton({ n = 3, className = "h-24" }: { n?: number; className?: string }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: n }, (_, i) => (
        <Bone key={i} className={`rounded-lg ${className}`} />
      ))}
    </div>
  );
}

/** Nothing for the first 300 ms: a fast answer must not blink. */
export function Late({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setOn(true), 300);
    return () => clearTimeout(timer);
  }, []);
  return on ? <>{children}</> : null;
}

interface EmptyProps {
  title: string;
  text?: string;
  children?: ReactNode;
}

export function Empty({ title, text, children }: EmptyProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <div className="mb-2 flex size-24 items-center justify-center rounded-full rounded-bl-md bg-accent-soft text-on-accent-soft">
        <Droplet size={36} strokeWidth={1.25} aria-hidden="true" />
      </div>
      <p className="t-h3">{title}</p>
      {text && <p className="t-small text-text-2">{text}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

export function Failed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useT();
  const code = codeOf(error);
  const gone = code === "NOT_FOUND";
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center" role="alert">
      <CircleAlert size={32} strokeWidth={1.75} className="text-danger" aria-hidden="true" />
      <p className="t-body">{t(code === "NETWORK" || code === "INTERNAL" ? "err.load" : ERROR_TEXT[code])}</p>
      <Button look="plain" onClick={gone ? () => replace("/") : onRetry}>
        {t(gone ? "err.home" : "err.refresh")}
      </Button>
    </div>
  );
}

interface LoadProps<T> {
  query: { data: T | undefined; error: unknown; isError: boolean; refetch: () => unknown };
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
}

/** Data already on the screen stays there when a refresh fails. */
export function Load<T>({ query, skeleton, children }: LoadProps<T>) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) return <Failed error={query.error} onRetry={() => void query.refetch()} />;
  return <Late>{skeleton}</Late>;
}
