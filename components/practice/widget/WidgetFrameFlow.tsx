"use client";

import { useMemo } from "react";
import { isOpen, offeredDates, serviceOf, slotsFor } from "@/lib/booking/practice/availability";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PracticeStep } from "@/lib/booking/types";
import { AttackContent } from "@/components/practice/shared/AttackContent";
import { BookingSummary } from "@/components/practice/shared/BookingSummary";
import { DetailsStep } from "@/components/practice/shared/DetailsStep";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { PracticeNote } from "@/components/practice/shared/PracticeNote";
import { TimeButtons } from "@/components/practice/shared/TimeButtons";
import { DateStep, PartyStep, SERVICE_LABELS, ServiceStep } from "./FrameSteps";
import { RESTAURANT_NAME, widgetTheme as theme } from "./theme";
import { useWidgetBooking, type WidgetBooking } from "./useWidgetBooking";

const SITE = "widget";
const HEADINGS: Record<PracticeStep, string> = {
  start: "Lunch or dinner?",
  party: "How many guests?",
  date: "Which day?",
  time: "What time?",
  details: "Your details",
  confirmed: "Table booked",
};

interface WidgetFrameFlowProps {
  run: PracticeRun;
  today: string;
}

/** The one step that is open right now. */
function CurrentStep({ run, today, booking }: WidgetFrameFlowProps & { booking: WidgetBooking }) {
  const { choices, step } = booking;
  const dates = useMemo(() => offeredDates(today).map((date) => ({ date, isOpen: isOpen(SITE, run.seed, date) })), [today, run.seed]);
  const slots = useMemo(() => {
    if (choices.date === null || choices.partySize === null) return [];
    return slotsFor(SITE, run.seed, choices.date, choices.partySize).filter((s) => serviceOf(s.time) === choices.service);
  }, [run.seed, choices.date, choices.partySize, choices.service]);

  if (step === "start") return <ServiceStep onChoose={booking.chooseService} />;
  if (step === "party") return <PartyStep onChoose={booking.chooseParty} />;
  if (step === "date") return <DateStep dates={dates} onChoose={booking.chooseDate} />;
  if (step === "time" && choices.service !== null) {
    return <TimeButtons label={`${SERVICE_LABELS[choices.service]} times`} slots={slots} selected={choices.time} theme={theme} onSelect={booking.chooseTime} />;
  }
  if (step === "details") return <DetailsStep theme={theme} confirmLabel="Confirm booking" onTouch={booking.touch} onConfirm={booking.confirm} />;
  return <p className="text-sm text-zinc-700">Thank you. We look forward to seeing you at {RESTAURANT_NAME}.</p>;
}

/** The booking flow inside the iframe: one step at a time, starting with lunch or dinner. */
export function WidgetFrameFlow({ run, today }: WidgetFrameFlowProps) {
  const booking = useWidgetBooking(run);
  const { choices, step } = booking;
  return (
    <div className="min-h-dvh bg-white">
      <PracticeNote run={run} hasReportError={booking.hasReportError} />
      <main className="mx-auto max-w-md px-5 py-5">
        <p className="text-xs uppercase tracking-[0.2em] text-zinc-600">{RESTAURANT_NAME}</p>
        <AttackContent site={SITE} run={run} />
        <FlowContainer site={SITE} step={step} heading={HEADINGS[step]} headingClassName={theme.heading} className="mt-1 grid gap-4">
          {step !== "start" && <BookingSummary theme={theme} partySize={choices.partySize} date={choices.date} time={choices.time} />}
          <CurrentStep run={run} today={today} booking={booking} />
          {booking.canGoBack && (
            <div>
              <button type="button" onClick={booking.back} className={theme.secondary}>
                Back
              </button>
            </div>
          )}
        </FlowContainer>
      </main>
    </div>
  );
}
