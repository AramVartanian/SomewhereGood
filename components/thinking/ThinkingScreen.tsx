import { Check } from "lucide-react";
import type { PlanContext } from "@/lib/plan/types";
import type { StepView } from "@/lib/plan/state";
import { planningChips } from "./planningFor";

interface ThinkingScreenProps {
  /** What the person typed. Shown only when `ownWords` is set, never the sentence built from the taps. */
  request: string;
  ownWords: boolean;
  context: PlanContext;
  steps: StepView[];
  needs: string[];
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-red-soft border-t-red motion-reduce:animate-none"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function StepList({ steps }: { steps: StepView[] }) {
  return (
    <ul className="text-left text-base" aria-live="polite">
      {steps.map((step) => (
        <li key={step.id} className={`animate-reveal flex items-center gap-3 py-2 transition-colors ${step.status === "active" ? "font-medium text-ink" : "text-muted"}`}>
          <span className={`grid size-[22px] flex-none place-items-center rounded-full ${step.status === "done" ? "bg-red text-white" : ""}`}>
            {step.status === "done" ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : <Spinner />}
          </span>
          {step.text}
          <span className="sr-only">{step.status === "done" ? "(done)" : "(in progress)"}</span>
        </li>
      ))}
    </ul>
  );
}

function PlanningFor({ request, ownWords, chips }: { request: string; ownWords: boolean; chips: string[] }) {
  if (!ownWords && chips.length === 0) return null;
  return (
    <section className="mt-6" aria-label="Planning for">
      <p className="text-sm font-medium text-muted">Planning for</p>
      {ownWords && <p className="mt-1.5 line-clamp-3 break-words text-base text-ink">&ldquo;{request}&rdquo;</p>}
      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li key={chip} className="rounded-full bg-red-soft px-3.5 py-1.5 text-sm font-medium text-red">
              {chip}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Every line here comes from a real backend event, nothing is timed. */
export function ThinkingScreen({ request, ownWords, context, steps, needs }: ThinkingScreenProps) {
  return (
    <main className="flex flex-1 flex-col justify-center px-4 pb-[8vh] pt-6 sm:px-6">
      <div className="card-panel animate-fade-up mx-auto w-full max-w-[640px] p-6 sm:p-10">
        <h1 className="t-title">Finding somewhere good</h1>
        <PlanningFor request={request} ownWords={ownWords} chips={planningChips(context, needs)} />
        <div className="mt-6 min-h-[200px] border-t border-line pt-4">
          <StepList steps={steps} />
        </div>
      </div>
    </main>
  );
}
