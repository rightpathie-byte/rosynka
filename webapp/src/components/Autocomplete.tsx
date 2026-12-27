// A field with a list from the server under it (city, branch).
import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { haptic } from "../lib/telegram";
import { useT } from "../texts";
import { Field } from "./Field";
import { Bone } from "./States";

const TYPING_MS = 300;

interface Props<T> {
  label: string;
  error: string | null;
  disabled?: boolean;
  /** The chosen one's name; "" = nothing chosen. */
  value: string;
  /** Letters needed before the first question. */
  min: number;
  queryKey: readonly unknown[];
  search: (q: string) => Promise<T[]>;
  onFail: (e: unknown) => void;
  onPick: (item: T | null) => void;
  id: (item: T) => string;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** The field to fill after this one: a choice from the list leads straight to it. */
  next?: RefObject<HTMLInputElement | null>;
  children: (item: T) => ReactNode;
}

export function Autocomplete<T>({ label, error, disabled, value, min, queryKey, search, onFail, onPick, id, inputRef, next, children }: Props<T>) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  const ready = open && !disabled && q.length >= min;
  const { data, error: failed, isFetching } = useQuery({ queryKey: [...queryKey, q.toLowerCase()], queryFn: () => search(q), enabled: ready, staleTime: 10 * 60_000, retry: false });
  const fail = useRef(onFail);
  fail.current = onFail;
  useEffect(() => {
    if (failed) fail.current(failed);
  }, [failed]);

  return (
    <Field label={label} required error={error}>
      {(a) => (
        <div className="relative">
          <input
            {...a}
            ref={input}
            role="combobox"
            aria-expanded={ready}
            autoComplete="off"
            disabled={disabled}
            className={`${a.className} pr-11 text-ellipsis disabled:opacity-40`}
            placeholder={t("co.search_hint")}
            value={open ? typed : value}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              setTyped(e.target.value);
              if (value) onPick(null);
            }}
          />
          {(value || typed) && (
            <button
              type="button"
              aria-label={t("search.clear")}
              className="absolute top-0 right-0 flex size-12 items-center justify-center text-text-2"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setTyped("");
                onPick(null);
                input.current?.focus();
              }}
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          {/* As high as the space between a field in the middle and the keyboard. */}
          {ready && (
            <ul role="listbox" className="mt-1.5 max-h-44 overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface">
              {!data && isFetching && [0, 1, 2].map((i) => <li key={i} className="flex h-[52px] items-center px-4"><Bone className="h-4 w-2/3 rounded-sm" /></li>)}
              {data?.length === 0 && <li className="t-small px-4 py-3 text-text-2">{t("co.no_match")}</li>}
              {data?.map((item) => (
                <li key={id(item)} role="option" aria-selected={false}>
                  <button
                    type="button"
                    className="flex min-h-[52px] w-full flex-col items-start justify-center border-b border-border px-4 py-2 text-left"
                    // The field must not lose focus before the tap is counted.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      haptic.select();
                      // At once, inside the tap: the next field must be enabled before it takes the focus, and only
                      // from a tap does iPhone keep the keyboard open.
                      flushSync(() => {
                        onPick(item);
                        setTyped("");
                        setOpen(false);
                      });
                      if (next?.current) next.current.focus();
                      else input.current?.blur();
                    }}
                  >
                    {children(item)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Field>
  );
}
