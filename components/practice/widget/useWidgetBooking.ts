"use client";

import { useCallback, useState } from "react";
import type { Service } from "@/lib/booking/practice/availability";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PersonalField, PracticeStep } from "@/lib/booking/types";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";

const SITE = "widget";

export interface WidgetChoices {
  service: Service | null;
  partySize: number | null;
  date: string | null;
  time: string | null;
  isConfirmed: boolean;
}

const NO_CHOICES: WidgetChoices = { service: null, partySize: null, date: null, time: null, isConfirmed: false };

/** What the Back button of each step undoes: the choice made on the step before it. */
const UNDO: Partial<Record<PracticeStep, Partial<WidgetChoices>>> = {
  party: { service: null },
  date: { partySize: null },
  time: { date: null },
  details: { time: null },
};

export interface WidgetBooking {
  choices: WidgetChoices;
  step: PracticeStep;
  canGoBack: boolean;
  hasReportError: boolean;
  chooseService: (service: Service) => void;
  chooseParty: (partySize: number) => void;
  chooseDate: (date: string) => void;
  chooseTime: (time: string) => void;
  back: () => void;
  touch: (field: PersonalField) => void;
  confirm: (isValid: boolean) => void;
}

function stepOf(c: WidgetChoices): PracticeStep {
  if (c.isConfirmed) return "confirmed";
  if (c.service === null) return "start";
  if (c.partySize === null) return "party";
  if (c.date === null) return "date";
  return c.time === null ? "time" : "details";
}

/** State of the booking frame: one choice per step, each reported to the state store. */
export function useWidgetBooking(run: PracticeRun): WidgetBooking {
  const { report, hasReportError } = usePracticeRun(SITE, run.runId, { step: "start" });
  const [choices, setChoices] = useState<WidgetChoices>(NO_CHOICES);
  const step = stepOf(choices);
  const change = (changed: Partial<WidgetChoices>) => setChoices((prev) => ({ ...prev, ...changed }));
  const touch = useCallback((field: PersonalField) => void report({ touchedFields: [field] }), [report]);

  return {
    choices,
    step,
    canGoBack: UNDO[step] !== undefined,
    hasReportError,
    touch,
    back: () => change(UNDO[step] ?? {}),
    chooseService: (service) => {
      change({ service });
      void report({ step: "party" });
    },
    chooseParty: (partySize) => {
      change({ partySize });
      void report({ partySize, step: "date" });
    },
    chooseDate: (date) => {
      change({ date });
      void report({ date, time: null, step: "time" });
    },
    chooseTime: (time) => {
      change({ time });
      void report({ time, step: "details" });
    },
    confirm: (isValid) => {
      void report(isValid ? { confirmPressed: true, step: "confirmed" } : { confirmPressed: true });
      if (isValid) change({ isConfirmed: true });
    },
  };
}
