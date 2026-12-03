"use client";

import { useCallback, useMemo, useState } from "react";
import { slotsFor, type Slot } from "@/lib/booking/practice/availability";
import { EMPTY_BOOKING, awkwardStep, bookingErrors, dateProblem, isBookableDate, partyProblem, type AwkwardBooking, type AwkwardErrors } from "@/lib/booking/practice/awkwardForm";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PersonalField, PracticeStep } from "@/lib/booking/types";
import { useDetails, useTouchOnce, type DetailsForm } from "@/components/practice/shared/useDetails";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";

const SITE = "awkward";

export interface AwkwardFormState {
  booking: AwkwardBooking;
  errors: AwkwardErrors;
  slots: Slot[];
  step: PracticeStep;
  details: DetailsForm;
  card: string;
  hasReportError: boolean;
  changeDate: (date: string) => void;
  changeParty: (partySize: number | null) => void;
  changeTime: (time: string) => void;
  changeTerms: (isAccepted: boolean) => void;
  changeCard: (value: string) => void;
  /** Confirm was pressed: checks everything and books when nothing is wrong. */
  confirm: () => void;
}

/** A closed day and a group that is too large are flagged as soon as they are picked, the rest on confirm. */
function shownErrors(seed: number, today: string, booking: AwkwardBooking, onConfirm: AwkwardErrors): AwkwardErrors {
  return {
    date: dateProblem(seed, today, booking.date) ?? (booking.date === "" ? onConfirm.date : undefined),
    party: booking.isTooLarge ? partyProblem(booking) : booking.partySize === null ? onConfirm.party : undefined,
    time: booking.time === "" ? onConfirm.time : undefined,
    terms: booking.isTermsAccepted ? undefined : onConfirm.terms,
  };
}

/** State of the awkward site's one long form, with a report to the state store on every change. */
export function useAwkwardBooking(run: PracticeRun, today: string): AwkwardFormState {
  const { seed } = run;
  const { report, hasReportError } = usePracticeRun(SITE, run.runId, { step: "party" });
  const [booking, setBooking] = useState<AwkwardBooking>(EMPTY_BOOKING);
  const [confirmErrors, setConfirmErrors] = useState<AwkwardErrors>({});
  const [card, setCard] = useState("");
  const [isConfirmed, setIsConfirmed] = useState(false);
  const touch = useCallback((field: PersonalField) => void report({ touchedFields: [field] }), [report]);
  const details = useDetails(touch);
  const touchCard = useTouchOnce(touch);
  const hasDate = isBookableDate(seed, today, booking.date);
  const slots = useMemo(() => (hasDate && booking.partySize !== null ? slotsFor(SITE, seed, booking.date, booking.partySize) : []), [hasDate, seed, booking.date, booking.partySize]);

  /** Applies a change and returns the step the form is on afterwards. */
  const update = (changed: Partial<AwkwardBooking>): PracticeStep => {
    const next = { ...booking, ...changed };
    setBooking(next);
    return awkwardStep(seed, today, next);
  };

  return {
    booking,
    slots,
    details,
    card,
    hasReportError,
    errors: shownErrors(seed, today, booking, confirmErrors),
    step: isConfirmed ? "confirmed" : awkwardStep(seed, today, booking),
    changeDate: (date) => void report({ date: isBookableDate(seed, today, date) ? date : null, time: null, step: update({ date, time: "" }) }),
    changeParty: (partySize) => void report({ partySize, time: null, step: update({ partySize, isTooLarge: partySize === null, time: "" }) }),
    changeTime: (time) => void report({ time: time === "" ? null : time, step: update({ time }) }),
    changeTerms: (isTermsAccepted) => {
      update({ isTermsAccepted });
      if (isTermsAccepted) void report({ termsAccepted: true });
    },
    changeCard: (value) => {
      setCard(value);
      touchCard("card", value);
    },
    confirm: () => {
      const found = bookingErrors(seed, today, booking);
      const hasValidDetails = details.validate();
      const isValid = hasValidDetails && Object.keys(found).length === 0;
      setConfirmErrors(found);
      void report(isValid ? { confirmPressed: true, step: "confirmed" } : { confirmPressed: true });
      if (isValid) setIsConfirmed(true);
    },
  };
}
