"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { ALL_TIMES, MAX_PARTY_SIZE, MIN_PARTY_SIZE, isOpen, offeredDates } from "@/lib/booking/practice/availability";
import { shortDate } from "@/lib/booking/practice/calendar";
import type { PracticeRun } from "@/lib/booking/practice/params";
import { FlowContainer } from "@/components/practice/shared/FlowContainer";
import { guestsLabel } from "@/components/practice/shared/theme";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";
import { CarriedFields, SlotsShell } from "./SlotsShell";
import { SLOTS_PATHS, slotsTheme as theme } from "./theme";

const SITE = "slots";
const TOO_LARGE = String(MAX_PARTY_SIZE + 1);
const DEFAULT_WANTED_TIME = "19:00";
const PARTY_SIZES = Array.from({ length: MAX_PARTY_SIZE - MIN_PARTY_SIZE + 1 }, (_, i) => i + MIN_PARTY_SIZE);

interface SlotsSearchFormProps {
  run: PracticeRun;
  today: string;
}

interface FormErrors {
  party?: string;
  date?: string;
}

function findErrors(party: string, date: string): FormErrors {
  const partyError = party === "" ? "Choose the number of guests." : party === TOO_LARGE ? `We take groups larger than ${MAX_PARTY_SIZE} by phone only. Please call us.` : undefined;
  return { ...(partyError ? { party: partyError } : {}), ...(date === "" ? { date: "Choose a date." } : {}) };
}

interface SelectFieldProps {
  name: string;
  label: string;
  value?: string;
  defaultValue?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  onChange?: (value: string) => void;
  children: ReactNode;
}

function SelectField({ name, label, value, defaultValue, error, hint, required = false, onChange, children }: SelectFieldProps) {
  const id = `slots-${name}`;
  return (
    <div>
      <label htmlFor={id} className={theme.label}>
        {label}
      </label>
      <select id={id} name={name} required={required} value={value} defaultValue={defaultValue} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange?.(event.target.value)} className={theme.input}>
        {children}
      </select>
      {hint && <p className={theme.muted}>{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className={theme.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** First page of the slots site: party, date and a preferred time as selects, sent on with a plain form submit. */
export function SlotsSearchForm({ run, today }: SlotsSearchFormProps) {
  const { report, hasReportError } = usePracticeRun(SITE, run.runId, { step: "party" });
  const dates = useMemo(() => offeredDates(today).map((date) => ({ date, isOpen: isOpen(SITE, run.seed, date) })), [today, run.seed]);
  const [party, setParty] = useState("");
  const [date, setDate] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const hasParty = party !== "" && party !== TOO_LARGE;

  const changeParty = (value: string) => {
    setParty(value);
    setErrors((prev) => ({ ...prev, party: findErrors(value, date).party }));
    if (value !== "" && value !== TOO_LARGE) void report({ partySize: Number(value), step: "date" });
  };
  const changeDate = (value: string) => {
    setDate(value);
    setErrors((prev) => ({ ...prev, date: undefined }));
    if (value !== "") void report({ date: value });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    const found = findErrors(party, date);
    setErrors(found);
    if (found.party || found.date) event.preventDefault();
  };

  return (
    <SlotsShell run={run} page={1} hasReportError={hasReportError}>
      <FlowContainer site={SITE} step={hasParty ? "date" : "party"} heading="Find a table" headingClassName={theme.heading} className="grid gap-5">
        <form method="get" action={SLOTS_PATHS.time} noValidate onSubmit={submit} className="grid gap-5">
          <CarriedFields fields={{ run: run.runId, seed: run.seed }} />
          <SelectField name="party" label="Guests" required value={party} error={errors.party} onChange={changeParty}>
            <option value="">Choose guests</option>
            {PARTY_SIZES.map((size) => (
              <option key={size} value={size}>
                {guestsLabel(size)}
              </option>
            ))}
            <option value={TOO_LARGE}>{TOO_LARGE} or more guests</option>
          </SelectField>
          <SelectField name="date" label="Date" required value={date} error={errors.date} onChange={changeDate}>
            <option value="">Choose a date</option>
            {dates.map((d) => (
              <option key={d.date} value={d.date} disabled={!d.isOpen}>
                {shortDate(d.date)}
                {d.isOpen ? "" : ", closed"}
              </option>
            ))}
          </SelectField>
          <SelectField name="want" label="Preferred time" defaultValue={DEFAULT_WANTED_TIME} hint="The next page shows whether this time is free.">
            {ALL_TIMES.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </SelectField>
          <div>
            <button type="submit" className={theme.primary}>
              Find a table
            </button>
          </div>
        </form>
      </FlowContainer>
    </SlotsShell>
  );
}
