"use client";

import { useCallback, useRef, useState } from "react";
import { EMPTY_DETAILS, hasErrors, validateDetails, type DetailErrors, type DetailField, type DetailValues } from "@/lib/booking/practice/details";
import type { PersonalField } from "@/lib/booking/types";

/** Calls `onTouch` the first time a personal field receives any input. */
export function useTouchOnce(onTouch: (field: PersonalField) => void): (field: PersonalField, value: string) => void {
  const touched = useRef<readonly PersonalField[]>([]);
  return useCallback(
    (field, value) => {
      if (value === "" || touched.current.includes(field)) return;
      touched.current = [...touched.current, field];
      onTouch(field);
    },
    [onTouch],
  );
}

export interface DetailsForm {
  values: DetailValues;
  errors: DetailErrors;
  setField: (field: DetailField, value: string) => void;
  /** Shows the errors and says whether the details can be used. */
  validate: () => boolean;
}

export function useDetails(onTouch: (field: PersonalField) => void): DetailsForm {
  const [values, setValues] = useState<DetailValues>(EMPTY_DETAILS);
  const [errors, setErrors] = useState<DetailErrors>({});
  const touch = useTouchOnce(onTouch);

  const setField = useCallback(
    (field: DetailField, value: string) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      touch(field, value);
    },
    [touch],
  );

  const validate = useCallback((): boolean => {
    const found = validateDetails(values);
    setErrors(found);
    return !hasErrors(found);
  }, [values]);

  return { values, errors, setField, validate };
}
