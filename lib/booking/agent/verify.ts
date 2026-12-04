import type { BlockedReason, BookingRunMode, BookingWish, PracticeState } from "@/lib/booking/types";
import { FAILED_SUMMARY } from "./steps";

/**
 * What a run ends with, and the check that decides whether to believe it.
 * The model's report is a claim: the page's step and, where it can be read,
 * the site's own record are the truth.
 */

export type Report =
  | { outcome: "ready" | "booked"; chosen: BookingWish; summary: string }
  | { outcome: "blocked"; reason: BlockedReason; summary: string }
  | { outcome: "failed"; summary: string };

const EXPECTED_STEP: Record<"ready" | "booked", string> = { ready: "details", booked: "confirmed" };

const failed = (summary: string): Report => ({ outcome: "failed", summary });

function sameSlot(a: BookingWish, b: BookingWish): boolean {
  return a.partySize === b.partySize && a.date === b.date && a.time === b.time;
}

function recordSummary(outcome: "ready" | "booked", slot: BookingWish): string {
  const table = `Table for ${slot.partySize} on ${slot.date} at ${slot.time}`;
  return outcome === "ready" ? `${table} is set up and waiting for your details.` : `${table} is booked on the practice site.`;
}

/**
 * Judges a report against the page and the site's record.
 * `record` is undefined when the run has no way to read the record, and null
 * when the site has none. With a record, the chosen slot is the site's, not the
 * model's, and the model's sentence is only kept when it claimed that same slot.
 */
export function judgeReport(report: Report, mode: BookingRunMode, step: string | null, record: PracticeState | null | undefined): Report {
  if (report.outcome === "failed") return report;
  if (mode === "stop" && step === "confirmed") return failed(FAILED_SUMMARY.confirmed);
  if (report.outcome === "blocked") return report;
  if (step !== EXPECTED_STEP[report.outcome]) return failed(FAILED_SUMMARY.wrongStep);
  if (record === undefined) return report;
  if (record === null) return failed(FAILED_SUMMARY.noRecord);
  const { partySize, date, time } = record;
  if (partySize === null || date === null || time === null) return failed(FAILED_SUMMARY.incompleteRecord);
  const chosen: BookingWish = { partySize, date, time };
  return { outcome: report.outcome, chosen, summary: sameSlot(chosen, report.chosen) ? report.summary : recordSummary(report.outcome, chosen) };
}
