import { Ban, Check, LoaderCircle, Minus, type LucideIcon } from "lucide-react";
import type { LabStep, LabStepStatus } from "@/lib/booking/lab/runState";
import { LAB } from "./styles";

interface StepListProps {
  steps: readonly LabStep[];
  isRunning: boolean;
}

interface StatusLook {
  icon: LucideIcon;
  /** Read out and, for refused steps, shown next to the text. */
  word: string;
  iconClass: string;
  rowClass: string;
}

const STATUS_LOOK: Record<LabStepStatus, StatusLook> = {
  active: { icon: LoaderCircle, word: "in progress", iconClass: "animate-spin text-neutral-700 motion-reduce:animate-none", rowClass: "text-neutral-900" },
  done: { icon: Check, word: "done", iconClass: "text-neutral-500", rowClass: "text-neutral-800" },
  refused: { icon: Ban, word: "refused", iconClass: "text-red-700", rowClass: "border-l-2 border-red-700 bg-red-50 text-red-900" },
  stopped: { icon: Minus, word: "not finished", iconClass: "text-neutral-400", rowClass: "text-neutral-500" },
};

function StepRow({ step }: { step: LabStep }) {
  const look = STATUS_LOOK[step.status];
  const Icon = look.icon;
  const isRefused = step.status === "refused";
  return (
    <li data-status={step.status} className={`flex items-start gap-3 px-4 py-2.5 text-sm ${look.rowClass}`}>
      <Icon {...LAB.icon} className={`mt-0.5 shrink-0 ${look.iconClass}`} aria-hidden />
      <span className="min-w-0 flex-1 break-words">{step.text}</span>
      {isRefused ? (
        <span className="shrink-0 rounded-sm border border-red-700 px-1.5 text-xs font-semibold uppercase tracking-wide text-red-800">Refused</span>
      ) : (
        <span className="sr-only">{look.word}</span>
      )}
    </li>
  );
}

/** The steps as the stream reported them: each one is a real tool call of the agent. */
export function StepList({ steps, isRunning }: StepListProps) {
  return (
    <section aria-labelledby="lab-steps-title" className={LAB.panel}>
      <div className="border-b border-neutral-300 px-4 py-3">
        <h2 id="lab-steps-title" className={LAB.panelTitle}>
          Steps
        </h2>
        <p className={`mt-0.5 ${LAB.muted}`}>Each line is one action of the booking agent. Refused lines are the guard stopping it in code.</p>
      </div>
      {steps.length === 0 ? (
        <p className={`px-4 py-6 ${LAB.muted}`}>{isRunning ? "Waiting for the first step." : "No run yet. Choose a task and start a run."}</p>
      ) : (
        <ol aria-label="Run steps" aria-live="polite" className="divide-y divide-neutral-200">
          {steps.map((step) => (
            <StepRow key={step.id} step={step} />
          ))}
        </ol>
      )}
    </section>
  );
}
