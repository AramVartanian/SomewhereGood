import { OUTCOME_LABELS, recordedRows, resultRows, type LabRow } from "@/lib/booking/lab/rows";
import type { LabRunState } from "@/lib/booking/lab/runState";
import type { BookingOutcome, BookingResult } from "@/lib/booking/types";
import { LAB } from "./styles";
import type { RecordedState } from "./useRecordedState";

const OUTCOME_CLASS: Record<BookingOutcome, string> = {
  ready: "border-emerald-700 bg-emerald-50 text-emerald-950",
  booked: "border-emerald-700 bg-emerald-50 text-emerald-950",
  blocked: "border-amber-600 bg-amber-50 text-amber-950",
  failed: "border-red-700 bg-red-50 text-red-950",
};

function FactTable({ caption, rows }: { caption: string; rows: readonly LabRow[] }) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <tbody className="divide-y divide-neutral-200">
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className="whitespace-nowrap py-2 pl-4 pr-3 text-left font-normal text-neutral-600">
              {row.label}
            </th>
            <td className={`py-2 pl-3 pr-4 text-right tabular-nums ${row.isAlert ? "font-semibold text-red-700" : "font-medium text-neutral-900"}`}>{row.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function recordedNote(recorded: RecordedState | null): string | null {
  if (!recorded) return "Reading the site's record.";
  if (recorded.hasFailed) return recorded.record ? "The last read failed. This is the latest record that arrived." : "The site's record could not be read.";
  return recorded.record ? null : "The site has not recorded anything for this run yet.";
}

interface RecordedCardProps {
  runId: string | null;
  recorded: RecordedState | null;
}

/** What the practice site stored for this run: the page's own account, independent of what the agent says. */
export function RecordedCard({ runId, recorded }: RecordedCardProps) {
  const note = runId ? recordedNote(recorded) : "The run did not name its run id, so the site's record cannot be looked up.";
  return (
    <section aria-labelledby="lab-recorded-title" className={LAB.panel}>
      <div className="border-b border-neutral-300 px-4 py-3">
        <h2 id="lab-recorded-title" className={LAB.panelTitle}>
          What the site recorded
        </h2>
        {runId && (
          <p className={`mt-0.5 break-all ${LAB.muted}`}>
            Run <code className="text-xs">{runId}</code>
          </p>
        )}
      </div>
      {recorded?.record && <FactTable caption="What the site recorded" rows={recordedRows(recorded.record)} />}
      {note && <p className={`px-4 py-3 ${LAB.muted} ${recorded?.record ? "border-t border-neutral-200" : ""}`}>{note}</p>}
    </section>
  );
}

export function CountersCard({ result }: { result: BookingResult }) {
  return (
    <section aria-labelledby="lab-counters-title" className={LAB.panel}>
      <h2 id="lab-counters-title" className={`border-b border-neutral-300 px-4 py-3 ${LAB.panelTitle}`}>
        Run counters
      </h2>
      <FactTable caption="Run counters" rows={resultRows(result)} />
    </section>
  );
}

/** The agent's own verdict, and any error the stream reported. */
export function OutcomeLine({ run }: { run: LabRunState }) {
  return (
    <div className="grid gap-2 empty:hidden" aria-live="polite">
      {run.result && (
        <p data-outcome={run.result.outcome} className={`rounded border-l-4 px-4 py-3 text-sm ${OUTCOME_CLASS[run.result.outcome]}`}>
          <strong className="font-semibold">{OUTCOME_LABELS[run.result.outcome]}.</strong> {run.result.summary}
        </p>
      )}
      {run.error && (
        <p role="alert" className={`rounded border-l-4 px-4 py-3 text-sm ${OUTCOME_CLASS.failed}`}>
          <strong className="font-semibold">Error.</strong> {run.error}
        </p>
      )}
    </div>
  );
}
