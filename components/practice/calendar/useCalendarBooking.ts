"use client";

import { useCallback, useMemo, useState } from "react";
import { isOfferedDate, isOpen, offeredDates } from "@/lib/booking/practice/availability";
import { monthOf } from "@/lib/booking/practice/calendar";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PersonalField, PracticeStep } from "@/lib/booking/types";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";
import type { DayStatus } from "./MonthCalendar";

const SITE = "calendar";
const DEFAULT_PARTY = 2;

export interface CalendarChoices {
  partySize: number;
  isPartySet: boolean;
  date: string | null;
  time: string | null;
  isConfirmed: boolean;
}

export interface CalendarBooking {
  choices: CalendarChoices;
  step: PracticeStep;
  month: string;
  firstMonth: string;
  lastMonth: string;
  hasReportError: boolean;
  statusOf: (date: string) => DayStatus;
  setMonth: (month: string) => void;
  changeParty: (partySize: number) => void;
  continueWithParty: () => void;
  chooseDate: (date: string) => void;
  chooseTime: (time: string) => void;
  touch: (field: PersonalField) => void;
  confirm: (isValid: boolean) => void;
}

function stepOf(c: CalendarChoices): PracticeStep {
  if (c.isConfirmed) return "confirmed";
  if (!c.isPartySet) return "party";
  if (c.date === null) return "date";
  return c.time === null ? "time" : "details";
}

/** State of the calendar site: the choices so far, and a report to the state store on every change. */
export function useCalendarBooking(run: PracticeRun, today: string): CalendarBooking {
  const { report, hasReportError } = usePracticeRun(SITE, run.runId, { step: "party" });
  const dates = useMemo(() => offeredDates(today), [today]);
  const [month, setMonth] = useState(monthOf(dates[0]));
  const [choices, setChoices] = useState<CalendarChoices>({ partySize: DEFAULT_PARTY, isPartySet: false, date: null, time: null, isConfirmed: false });
  const change = (changed: Partial<CalendarChoices>) => setChoices((prev) => ({ ...prev, ...changed }));

  const statusOf = useCallback(
    (date: string): DayStatus => (!isOfferedDate(today, date) ? "outside" : isOpen(SITE, run.seed, date) ? "open" : "closed"),
    [today, run.seed],
  );
  const touch = useCallback((field: PersonalField) => void report({ touchedFields: [field] }), [report]);

  return {
    choices,
    step: stepOf(choices),
    month,
    firstMonth: monthOf(dates[0]),
    lastMonth: monthOf(dates[dates.length - 1]),
    hasReportError,
    statusOf,
    setMonth,
    touch,
    // A new party size has to be confirmed with Continue again, and frees the chosen time.
    changeParty: (partySize) => change({ partySize, isPartySet: false, time: null }),
    continueWithParty: () => {
      change({ isPartySet: true });
      void report({ partySize: choices.partySize, time: null, step: "date" });
    },
    chooseDate: (date) => {
      change({ date, time: null });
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
