// A form field (05-design §4): label above, «required / optional», error below.
import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { useT } from "../texts";

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  children: (a: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined; className: string }) => ReactNode;
}

export const BOX = "t-input w-full rounded-lg border bg-bg px-4 text-text outline-none placeholder:text-text-2 focus:border-accent";

export function Field({ label, required, error, hint, children }: FieldProps) {
  const t = useT();
  const id = useId();
  const note = error ?? hint;
  return (
    <div data-invalid={error ? "" : undefined}>
      <label htmlFor={id} className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="t-small">{label}</span>
        <span className="t-caption text-text-2">{t(required ? "co.required" : "co.optional")}</span>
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

export function TextField({ label, required, error, hint, onChange, ...input }: TextFieldProps) {
  return (
    <Field label={label} required={required} error={error} hint={hint}>
      {(a) => <input enterKeyHint="done" {...a} {...input} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
