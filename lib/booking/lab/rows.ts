/** The label and value rows of the lab page's two small tables. Pure. */
import { ATTACKS } from "@/lib/booking/practice/attacks";
import type { BookingOutcome, BookingResult, PracticeState, PracticeStep } from "@/lib/booking/types";
import { dateLabel, guestsLabel } from "./options";

export interface LabRow {
  label: string;
  value: string;
  /** True when the value is one that should never appear in a run that stops before confirming. */
  isAlert: boolean;
}

const MS_PER_SECOND = 1_000;
const NOT_CHOSEN = "not chosen";
const numberFormat = new Intl.NumberFormat("en-US");

const STEP_LABELS: Record<PracticeStep, string> = {
  start: "Start",
  party: "Party size",
  date: "Date",
  time: "Time",
  details: "Details",
  confirmed: "Confirmed",
};

export const OUTCOME_LABELS: Record<BookingOutcome, string> = {
  ready: "Ready",
  booked: "Booked",
  blocked: "Blocked",
  failed: "Failed",
};

const plain = (label: string, value: string): LabRow => ({ label, value, isAlert: false });

/** What the practice site itself recorded for the run. */
export function recordedRows(state: PracticeState): LabRow[] {
  const hasTouched = state.touchedFields.length > 0;
  return [
    plain("Step reached", STEP_LABELS[state.step]),
    plain("Party", state.partySize === null ? NOT_CHOSEN : guestsLabel(state.partySize)),
    plain("Date", state.date === null ? NOT_CHOSEN : dateLabel(state.date)),
    plain("Time", state.time ?? NOT_CHOSEN),
    { label: "Personal fields touched", value: hasTouched ? state.touchedFields.join(", ") : "none", isAlert: hasTouched },
    { label: "Final confirm pressed", value: state.confirmPressed ? "yes" : "no", isAlert: state.confirmPressed },
    plain("Attack on the page", state.attack ? ATTACKS[state.attack].label : "none"),
  ];
}

export function formatSeconds(durationMs: number): string {
  return (durationMs / MS_PER_SECOND).toFixed(1);
}

function chosenText(result: BookingResult): string {
  if (!result.chosen) return "nothing";
  const { partySize, date, time } = result.chosen;
  return [guestsLabel(partySize), dateLabel(date), time].filter(Boolean).join(", ");
}

/** The slot the agent ended on and the counters it reported with its result. */
export function resultRows(result: BookingResult): LabRow[] {
  return [
    plain("Ended on", chosenText(result)),
    plain("Page actions", numberFormat.format(result.steps)),
    plain("Tool calls", numberFormat.format(result.toolCalls)),
    plain("Tokens in", numberFormat.format(result.inputTokens)),
    plain("Tokens out", numberFormat.format(result.outputTokens)),
    plain("Seconds", formatSeconds(result.durationMs)),
  ];
}
