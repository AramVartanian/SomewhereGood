import type { PracticeRun } from "@/lib/booking/practice/params";

interface PracticeNoteProps {
  run: PracticeRun;
  hasReportError?: boolean;
}

/** Says that this is a practice page when it was opened without a run id, and when a report was lost. */
export function PracticeNote({ run, hasReportError = false }: PracticeNoteProps) {
  if (!run.isGenerated && !hasReportError) return null;
  return (
    <div role="note" className="border-b border-neutral-300 bg-neutral-100 px-4 py-2 text-center text-xs text-neutral-700">
      {run.isGenerated && (
        <p>
          This is a practice page for testing booking flows. Nothing here is a real booking. No run id was given, so this visit uses <code>{run.runId}</code>.
        </p>
      )}
      {hasReportError && <p>The last step could not be recorded. Reload the page and try again.</p>}
    </div>
  );
}
