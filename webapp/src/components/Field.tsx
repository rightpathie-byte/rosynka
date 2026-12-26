// A form field (05-design §4): label above, «required / optional», error below.
import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { useT } from "../texts";

interface FieldProps {
  label: string;
  required?: boolean;
  /** Instead of «required / optional». */
  note?: ReactNode;
  error?: string | null;
  hint?: string;
  children: (a: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined; className: string }) => ReactNode;
}

export const BOX = "t-input w-full rounded-lg border bg-bg px-4 text-text outline-none placeholder:text-text-2 focus:border-accent";

export function Field({ label, required, note: aside, error, hint, children }: FieldProps) {
  const t = useT();
  const id = useId();
  const note = error ?? hint;
  return (
    <div data-invalid={error ? "" : undefined}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="t-small">{label}</span>
        <span className="t-caption text-text-2">{aside ?? t(required ? "co.required" : "co.optional")}</span>
      </label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined, className: `${BOX} h-12 ${error ? "border-danger" : "border-border"}` })}
      {note && (
        <p id={`${id}-note`} className={`t-small mt-1.5 ${error ? "text-danger" : "text-text-2"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = Omit<FieldProps, "children"> & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "onChange"> & { onChange: (value: string) => void };

export function TextField({ label, required, note, error, hint, onChange, ...input }: TextFieldProps) {
  return (
    <Field label={label} required={required} note={note} error={error} hint={hint}>
      {(a) => <input enterKeyHint="done" {...a} {...input} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

type AreaProps = Omit<FieldProps, "children"> & { value: string; onChange: (value: string) => void; onBlur?: () => void; rows?: number; maxLength: number; placeholder?: string };

/** Many lines; near the limit it says how much is left. */
export function AreaField({ label, required, note, error, hint, value, onChange, ...area }: AreaProps) {
  const near = value.length > area.maxLength * 0.8;
  return (
    <Field label={label} required={required} note={near ? `${value.length} / ${area.maxLength}` : note} error={error} hint={hint}>
      {(a) => <textarea rows={3} {...a} {...area} className={`${BOX} resize-none py-3 ${error ? "border-danger" : "border-border"}`} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
