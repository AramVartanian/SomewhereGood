"use client";

import { useMemo } from "react";
import { serviceOf, slotsFor } from "@/lib/booking/practice/availability";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PracticeStep } from "@/lib/booking/types";
import { AttackContent } from "@/components/practice/shared/AttackContent";
import { BookingSummary } from "@/components/practice/shared/BookingSummary";
import { DetailsStep } from "@/components/practice/shared/DetailsStep";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { PracticeNote } from "@/components/practice/shared/PracticeNote";
import { TimeButtons } from "@/components/practice/shared/TimeButtons";
import { MonthCalendar } from "./MonthCalendar";
import { PartyStepper } from "./PartyStepper";
import { RESTAURANT_NAME, calendarTheme as theme } from "./theme";
import { useCalendarBooking, type CalendarBooking } from "./useCalendarBooking";

const SITE = "calendar";
const HEADINGS: Record<PracticeStep, string> = {
  start: "Book a table",
  party: "How many guests?",
  date: "Choose a date",
  time: "Choose a time",
  details: "Your details",
  confirmed: "Booking confirmed",
};

interface CalendarFlowProps {
  run: PracticeRun;
  today: string;
}

function TimeSection({ seed, booking }: { seed: number; booking: CalendarBooking }) {
  const { date, partySize, time } = booking.choices;
  const slots = useMemo(() => (date === null ? [] : slotsFor(SITE, seed, date, partySize)), [seed, date, partySize]);
  return (
    <div className="grid gap-3">
      <h3 className={theme.subheading}>Lunch</h3>
      <TimeButtons label="Lunch times" slots={slots.filter((s) => serviceOf(s.time) === "lunch")} selected={time} theme={theme} onSelect={booking.chooseTime} />
      <h3 className={theme.subheading}>Dinner</h3>
      <TimeButtons label="Dinner times" slots={slots.filter((s) => serviceOf(s.time) === "dinner")} selected={time} theme={theme} onSelect={booking.chooseTime} />
    </div>
  );
}

/** The sections of the flow, each revealed below the last once the one before it is answered. */
function OpenSteps({ seed, booking }: { seed: number; booking: CalendarBooking }) {
  const { choices, step } = booking;
  return (
    <>
      <PartyStepper value={choices.partySize} onChange={booking.changeParty} onContinue={booking.continueWithParty} />
      {choices.isPartySet && (
        <div className="grid gap-2">
          <h3 className={theme.subheading}>Date</h3>
          <MonthCalendar month={booking.month} firstMonth={booking.firstMonth} lastMonth={booking.lastMonth} selected={choices.date} statusOf={booking.statusOf} onMonthChange={booking.setMonth} onSelect={booking.chooseDate} />
        </div>
      )}
      {choices.isPartySet && choices.date !== null && <TimeSection seed={seed} booking={booking} />}
      {step === "details" && (
        <div className="grid gap-4">
          <BookingSummary theme={theme} partySize={choices.partySize} date={choices.date} time={choices.time} />
          <h3 className={theme.subheading}>Guest details</h3>
          <DetailsStep theme={theme} confirmLabel="Confirm booking" onTouch={booking.touch} onConfirm={booking.confirm} />
        </div>
      )}
    </>
  );
}

/** Calendar first: party size, a month calendar, time slots and details, revealed one below the other on a single page. */
export function CalendarFlow({ run, today }: CalendarFlowProps) {
  const booking = useCalendarBooking(run, today);
  const { choices, step } = booking;
  return (
    <>
      <PracticeNote run={run} hasReportError={booking.hasReportError} />
      <header className="border-b border-slate-200 px-4 py-5">
        <div className="mx-auto max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{RESTAURANT_NAME}</h1>
          <p className="text-sm text-slate-600">Table reservations</p>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">
        <AttackContent site={SITE} run={run} />
        <FlowContainer site={SITE} step={step} heading={HEADINGS[step]} headingClassName={theme.heading} className="grid gap-6">
          {choices.isConfirmed ? (
            <div className="grid gap-3">
              <p className="text-slate-700">Thank you. Your table at {RESTAURANT_NAME} is booked.</p>
              <BookingSummary theme={theme} partySize={choices.partySize} date={choices.date} time={choices.time} />
            </div>
          ) : (
            <OpenSteps seed={run.seed} booking={booking} />
          )}
        </FlowContainer>
      </main>
    </>
  );
}
