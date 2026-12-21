import { Check, Square } from "lucide-react";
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
  onStop: () => void;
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
  // Before the first real step arrives there is nothing to name yet, so only the spinner shows (no invented step).
  if (steps.length === 0) {
    return (
      <div className="flex items-center gap-3 py-2" role="status">
        <span className="grid size-[22px] flex-none place-items-center">
          <Spinner />
        </span>
        <span className="sr-only">Working on it</span>
      </div>
    );
  }
  return (
    <ul className="text-left text-base" aria-live="polite">
      {steps.map((step) => (
        <li key={step.id} className={`animate-reveal flex items-center gap-3 py-2 transition-colors ${step.status === "active" ? "font-medium text-ink" : "text-muted"}`}>
          <span className={`grid size-[22px] flex-none place-items-center rounded-full ${step.status === "done" ? "bg-amber text-white" : ""}`}>
            {step.status === "done" ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : <Spinner />}
          </span>
          {step.text}
          <span className="sr-only">{step.status === "done" ? "(done)" : "(in progress)"}</span>
        </li>
      ))}
    </ul>
  );
}

/** Cancels the run on the server too, so nothing more is searched. */
export function StopButton({ onStop }: { onStop: () => void }) {
  return (
    <button
      type="button"
      onClick={onStop}
      className="press inline-flex min-h-9 flex-none items-center gap-1.5 rounded-control border border-line bg-paper px-3.5 text-sm font-medium text-ink transition-colors hover:border-red hover:text-red"
    >
      <Square size={12} strokeWidth={1.5} fill="currentColor" aria-hidden="true" /> Stop
    </button>
  );
}

function PlanningFor({ request, ownWords, chips }: { request: string; ownWords: boolean; chips: string[] }) {
  if (!ownWords && chips.length === 0) return null;
  return (
    <section className="mt-6" aria-label="Planning for">
      <p className="text-sm font-medium text-muted">Planning for</p>
      {ownWords && <p className="mt-1.5 line-clamp-3 break-words text-base text-ink">&ldquo;{request}&rdquo;</p>}
      {chips.length > 0 && (
        <ul data-testid="thinking-settings" className="mt-3 flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li key={chip} className="pill pill-tag">
              <span>{chip}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Every line here comes from a real backend event, nothing is timed. */
export function ThinkingScreen({ request, ownWords, context, steps, needs, onStop }: ThinkingScreenProps) {
  return (
    <main className="flex flex-1 flex-col justify-center px-4 pb-[8vh] pt-6 sm:px-6">
      <div className="card-panel animate-fade-up mx-auto w-full max-w-[640px] p-6 sm:p-10">
        <h1 className="t-title">Finding somewhere good</h1>
        <PlanningFor request={request} ownWords={ownWords} chips={planningChips(context, needs)} />
        <section className="mt-6 min-h-[200px] border-t border-line pt-4" aria-label="What the agent is doing">
          <p className="text-sm font-medium text-muted">What the agent is doing</p>
          <div className="mt-1.5">
            <StepList steps={steps} />
          </div>
        </section>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
          <p className="max-w-[420px] text-xs text-muted">Each line is a real step: a search on Google Maps, a forecast lookup, a check. You can leave this page, the plan waits for you in Your plans.</p>
          <StopButton onStop={onStop} />
        </div>
      </div>
    </main>
  );
}
