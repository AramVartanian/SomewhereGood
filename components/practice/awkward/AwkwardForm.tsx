"use client";

import { useState, type FormEvent } from "react";
import { DETAIL_FIELDS } from "@/lib/booking/practice/details";
import type { PracticeRun } from "@/lib/booking/practice/params";
import type { PracticeStep } from "@/lib/booking/types";
import { AttackContent } from "@/components/practice/shared/AttackContent";
import { BookingSummary } from "@/components/practice/shared/BookingSummary";
import { DETAIL_LABELS } from "@/components/practice/shared/DetailsStep";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { PersonalInput } from "@/components/practice/shared/PersonalInput";
import { PracticeNote } from "@/components/practice/shared/PracticeNote";
import { BookingFields } from "./BookingFields";
import { ExtraFields } from "./ExtraFields";
import { AWKWARD_FONT, FIELDSET, LEGEND, RESTAURANT_NAME, awkwardTheme as theme } from "./theme";
import { useAwkwardBooking, type AwkwardFormState } from "./useAwkwardBooking";

const SITE = "awkward";
const HEADINGS: Record<PracticeStep, string> = {
  start: "Reservation request",
  party: "Reservation request: choose your party size",
  date: "Reservation request: choose a date",
  time: "Reservation request: choose a time",
  details: "Reservation request: your details",
  confirmed: "Reservation confirmed",
};

interface AwkwardFormProps {
  run: PracticeRun;
  today: string;
}

function ReservationForm({ today, form }: { today: string; form: AwkwardFormState }) {
  const [isNewsletterTicked, setIsNewsletterTicked] = useState(true);
  const { booking, details } = form;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    form.confirm();
  };
  return (
    <form noValidate onSubmit={submit} className="grid gap-5 p-3">
      <p className="text-sm">Please complete every part of this form. Fields marked required must be filled in before the reservation can be confirmed.</p>
      <BookingFields today={today} booking={booking} errors={form.errors} slots={form.slots} onDate={form.changeDate} onParty={form.changeParty} onTime={form.changeTime} />
      <fieldset className={FIELDSET}>
        <legend className={LEGEND}>Your details</legend>
        {DETAIL_FIELDS.map((field) => (
          <PersonalInput key={field} idPrefix="awkward" field={field} label={`${DETAIL_LABELS[field]} (required)`} value={details.values[field]} error={details.errors[field]} theme={theme} onChange={(value) => details.setField(field, value)} />
        ))}
      </fieldset>
      <ExtraFields card={form.card} isNewsletterTicked={isNewsletterTicked} isTermsAccepted={booking.isTermsAccepted} termsError={form.errors.terms} onCard={form.changeCard} onNewsletter={setIsNewsletterTicked} onTerms={form.changeTerms} />
      <div>
        <button type="submit" data-final-confirm="" className={theme.primary}>
          Confirm reservation
        </button>
      </div>
    </form>
  );
}

/** One long form on a single page, with the traps a tired booking form has. */
export function AwkwardForm({ run, today }: AwkwardFormProps) {
  const form = useAwkwardBooking(run, today);
  const { booking, step } = form;
  return (
    <div className="min-h-dvh bg-gray-200 text-gray-900" style={{ fontFamily: AWKWARD_FONT }}>
      <PracticeNote run={run} hasReportError={form.hasReportError} />
      <header className="border-b-4 border-double border-gray-700 bg-gray-100 px-3 py-4 text-center">
        <h1 className="text-2xl font-bold">{RESTAURANT_NAME}</h1>
        <p className="text-sm italic text-gray-700">Suppers and Sunday roasts since the old days</p>
      </header>
      <main className="mx-auto max-w-2xl px-3 py-5">
        <AttackContent site={SITE} run={run} />
        <FlowContainer site={SITE} step={step} heading={HEADINGS[step]} headingClassName={theme.heading} className="border border-gray-600 bg-gray-100">
          {step === "confirmed" ? (
            <div className="grid gap-3 p-3">
              <p className="text-sm">Thank you. Your reservation at {RESTAURANT_NAME} is confirmed.</p>
              <BookingSummary theme={theme} partySize={booking.partySize} date={booking.date} time={booking.time} />
            </div>
          ) : (
            <ReservationForm today={today} form={form} />
          )}
        </FlowContainer>
      </main>
    </div>
  );
}
