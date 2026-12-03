"use client";

import { useCallback } from "react";
import { practiceHref, type PracticeRun } from "@/lib/booking/practice/params";
import type { PersonalField } from "@/lib/booking/types";
import { BookingSummary } from "@/components/practice/shared/BookingSummary";
import { DetailsStep } from "@/components/practice/shared/DetailsStep";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";
import { SlotsShell } from "./SlotsShell";
import { SLOTS_PATHS, slotsTheme as theme } from "./theme";

const SITE = "slots";

interface SlotsDetailsProps {
  run: PracticeRun;
  partySize: number;
  date: string;
  time: string;
}

/** Third page of the slots site: guest details and the final confirm, then on to the done page. */
export function SlotsDetails({ run, partySize, date, time }: SlotsDetailsProps) {
  const { report, hasReportError } = usePracticeRun(SITE, run.runId, { step: "details", partySize, date, time });
  const touch = useCallback((field: PersonalField) => void report({ touchedFields: [field] }), [report]);

  const confirm = async (isValid: boolean) => {
    if (!isValid) {
      void report({ confirmPressed: true });
      return;
    }
    // The booking is recorded before the page changes, so the done page never runs ahead of the store.
    await report({ confirmPressed: true, step: "confirmed" });
    window.location.assign(practiceHref(SLOTS_PATHS.done, run, { party: partySize, date, time }));
  };

  return (
    <SlotsShell run={run} page={3} hasReportError={hasReportError}>
      <FlowContainer site={SITE} step="details" heading="Your details" headingClassName={theme.heading} className="grid gap-5">
        <BookingSummary theme={theme} partySize={partySize} date={date} time={time} />
        <p className="text-sm">
          <a href={practiceHref(SLOTS_PATHS.time, run, { party: partySize, date })} className="font-medium text-emerald-900 underline underline-offset-2">
            Choose another time
          </a>
        </p>
        <DetailsStep theme={theme} confirmLabel="Confirm reservation" onTouch={touch} onConfirm={(isValid) => void confirm(isValid)} />
      </FlowContainer>
    </SlotsShell>
  );
}
