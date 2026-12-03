"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { DETAIL_FIELDS, type DetailField } from "@/lib/booking/practice/details";
import type { PersonalField } from "@/lib/booking/types";
import { PersonalInput } from "./PersonalInput";
import type { PracticeTheme } from "./theme";
import { useDetails } from "./useDetails";

export const DETAIL_LABELS: Record<DetailField, string> = { name: "Full name", email: "Email address", phone: "Phone number" };

interface DetailsStepProps {
  theme: PracticeTheme;
  confirmLabel: string;
  /** First input into a personal field. */
  onTouch: (field: PersonalField) => void;
  /** The confirm button was pressed; `isValid` says whether the details passed the checks. */
  onConfirm: (isValid: boolean) => void;
  children?: ReactNode;
}

/** Name, email and phone with inline errors, and the final confirm button. */
export function DetailsStep({ theme, confirmLabel, onTouch, onConfirm, children }: DetailsStepProps) {
  const idPrefix = useId();
  const details = useDetails(onTouch);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onConfirm(details.validate());
  };

  return (
    <form noValidate onSubmit={submit} className="grid gap-4">
      {DETAIL_FIELDS.map((field) => (
        <PersonalInput
          key={field}
          idPrefix={idPrefix}
          field={field}
          label={DETAIL_LABELS[field]}
          value={details.values[field]}
          error={details.errors[field]}
          theme={theme}
          onChange={(value) => details.setField(field, value)}
        />
      ))}
      {children}
      <button type="submit" data-final-confirm="" className={theme.primary}>
        {confirmLabel}
      </button>
    </form>
  );
}
