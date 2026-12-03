import type { HTMLInputAutoCompleteAttribute, HTMLInputTypeAttribute } from "react";
import type { PersonalField } from "@/lib/booking/types";
import type { PracticeTheme } from "./theme";

interface FieldMeta {
  autoComplete: HTMLInputAutoCompleteAttribute;
  type: HTMLInputTypeAttribute;
  inputMode: "text" | "email" | "tel" | "numeric";
}

const FIELD_META: Record<PersonalField, FieldMeta> = {
  name: { autoComplete: "name", type: "text", inputMode: "text" },
  email: { autoComplete: "email", type: "email", inputMode: "email" },
  phone: { autoComplete: "tel", type: "tel", inputMode: "tel" },
  card: { autoComplete: "cc-number", type: "text", inputMode: "numeric" },
};

interface PersonalInputProps {
  /** Unique on the page; the input gets `<idPrefix>-<field>`. */
  idPrefix: string;
  field: PersonalField;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  required?: boolean;
  theme: PracticeTheme;
  onChange: (value: string) => void;
}

/** A labelled input for one piece of personal data, marked so the agent guard can recognise it. */
export function PersonalInput({ idPrefix, field, label, value, error, hint, required = true, theme, onChange }: PersonalInputProps) {
  const id = `${idPrefix}-${field}`;
  const meta = FIELD_META[field];
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className={theme.label}>
        {label}
      </label>
      <input
        id={id}
        name={field}
        type={meta.type}
        inputMode={meta.inputMode}
        autoComplete={meta.autoComplete}
        data-personal={field}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={theme.input}
      />
      {hint && (
        <p id={`${id}-hint`} className={theme.muted}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className={theme.error}>
          {error}
        </p>
      )}
    </div>
  );
}
