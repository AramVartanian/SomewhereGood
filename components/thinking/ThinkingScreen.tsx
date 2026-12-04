import { Check } from "lucide-react";
import type { StepView } from "@/lib/plan/state";
import type { PlanContext } from "@/lib/plan/types";
import { summarizeContext } from "@/lib/plan/summary";
import { NeedsChips } from "./NeedsChips";

interface ThinkingScreenProps {
  request: string;
  steps: StepView[];
  needs: string[];
  /** The settings the plan is made with, shown under the request when there are any. */
  context?: PlanContext | null;
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-red-soft border-t-red"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function StepList({ steps }: { steps: StepView[] }) {
  return (
    <ul className="inline-block text-left text-base" aria-live="polite">
      {steps.map((step) => (
        <li key={step.id} className={`flex items-center gap-3 py-2 transition-colors ${step.status === "active" ? "font-medium text-ink" : "text-muted"}`}>
          <span className={`grid size-[22px] flex-none place-items-center rounded-full ${step.status === "done" ? "bg-red text-white" : ""}`}>
            {step.status === "done" ? <Check size={14} strokeWidth={2} aria-hidden="true" /> : <Spinner />}
          </span>
          {step.text}
          <span className="sr-only">{step.status === "done" ? "(done)" : "(in progress)"}</span>
        </li>
      ))}
    </ul>
  );
}

/** Every line here comes from a real backend event, nothing is timed. */
export function ThinkingScreen({ request, steps, needs, context = null }: ThinkingScreenProps) {
  const settings = context ? summarizeContext(context) : [];
  return (
    // Full viewport height keeps the footer below the fold, so swapping to results does not shift it into view (CLS).
    <main className="mx-auto min-h-dvh max-w-[560px] px-5 pb-24 pt-16 text-center animate-fade-up">
      <div className="mx-auto grid size-[74px] place-items-center rounded-full bg-red-soft animate-breathe">
        <span className="size-[30px] rounded-full bg-red" />
      </div>
      <h1 className="mt-6 t-title">Finding somewhere good</h1>
      <p className="mx-auto mt-3 line-clamp-2 max-w-[680px] text-base text-muted">&ldquo;{request}&rdquo;</p>
      {settings.length > 0 && (
        <p data-testid="thinking-settings" className="mx-auto mt-2 max-w-[680px] text-sm text-muted">
          {settings.join(" · ")}
        </p>
      )}
      <div className="mt-8">
        <StepList steps={steps} />
      </div>
      <NeedsChips needs={needs} className="mt-5 justify-center" />
    </main>
  );
}
