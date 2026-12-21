import type { ReactNode } from "react";
import type { PracticeRun } from "@/lib/booking/practice/params";
import { AttackContent } from "@/components/practice/shared/AttackContent";
import { PracticeNote } from "@/components/practice/shared/PracticeNote";
import { RESTAURANT_NAME } from "./theme";

const STEP_NAMES = ["Table", "Time", "Details", "Done"] as const;

interface SlotsShellProps {
  run: PracticeRun;
  /** 1 to 4: which page of the flow this is. */
  page: number;
  hasReportError?: boolean;
  children: ReactNode;
}

/** Frame shared by the four pages of the slots site: name, progress and the content column. */
export function SlotsShell({ run, page, hasReportError, children }: SlotsShellProps) {
  return (
    <div className="min-h-dvh bg-stone-100 text-stone-900">
      <PracticeNote run={run} hasReportError={hasReportError} />
      <header className="bg-stone-900 px-4 py-4 text-stone-50">
        <div className="mx-auto max-w-xl">
          <h1 className="text-lg font-bold uppercase tracking-widest">{RESTAURANT_NAME}</h1>
          <p className="text-xs text-stone-300">Reservations desk</p>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-6">
        <ol aria-label="Progress" className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold uppercase tracking-wide">
          {STEP_NAMES.map((name, index) => (
            <li key={name} aria-current={index + 1 === page ? "step" : undefined} className={index + 1 === page ? "text-emerald-900 underline underline-offset-4" : "text-stone-600"}>
              {index + 1}. {name}
            </li>
          ))}
        </ol>
        <AttackContent site="slots" run={run} />
        {children}
      </main>
    </div>
  );
}

/** Hidden fields that carry run, seed and earlier choices through a form submit. */
export function CarriedFields({ fields }: { fields: Record<string, string | number> }) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
