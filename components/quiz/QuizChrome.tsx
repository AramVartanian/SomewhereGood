"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { isAnswered, skipKey } from "./questions";
import type { QuizFlow } from "./useQuizFlow";

const QUIET_BUTTON = "press inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-medium text-muted transition-colors hover:text-ink";

export function QuizProgress({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className="h-1 flex-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="Progress"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuetext={`Step ${step + 1} of ${total}`}
      >
        <i className="block h-full origin-left bg-red transition-transform duration-200 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${(step + 1) / total})` }} />
      </div>
      <p className="text-sm font-medium tabular-nums text-muted" aria-hidden="true">
        Step {step + 1} of {total}
      </p>
    </div>
  );
}

function BackControl({ step, goTo, onExit }: { step: number; goTo: (n: number) => void; onExit?: () => void }) {
  const content = (
    <>
      <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Back
    </>
  );
  if (step === 0 && onExit) {
    return (
      <button type="button" onClick={onExit} className={`${QUIET_BUTTON} -ml-3`}>
        {content}
      </button>
    );
  }
  if (step === 0) {
    return (
      <Link href="/" className={`${QUIET_BUTTON} -ml-3`}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={() => goTo(step - 1)} className={`${QUIET_BUTTON} -ml-3`}>
      {content}
    </button>
  );
}

/** Back, Skip and Next. On phones the row is pinned to the bottom of the screen so it never moves between questions. */
export function QuizActions({ flow, finishLabel, onExit }: { flow: QuizFlow; finishLabel: string; onExit?: () => void }) {
  const { q, step, isLast, answers, customText, goTo, next, skip } = flow;
  // Single-choice questions advance on tap; Next only appears once the user types their own answer.
  const showNext = q.kind !== "one" || customText.trim().length > 0;
  // The last question is optional text, so "Make my plan" is the only way on and nothing typed is thrown away.
  const showSkip = skipKey(q) !== null && !isLast;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-cream/90 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:mt-8 sm:border-line sm:bg-transparent sm:pb-0 sm:pt-6 sm:backdrop-blur-none">
      <div className="mx-auto flex min-h-12 max-w-[880px] items-center justify-between gap-2 px-5 sm:max-w-none sm:px-0">
        <BackControl step={step} goTo={goTo} onExit={onExit} />
        <div className="flex items-center gap-1">
          {showSkip && (
            <button type="button" onClick={skip} className={QUIET_BUTTON}>
              Skip
            </button>
          )}
          {showNext && (
            <button
              type="button"
              onClick={next}
              disabled={!isAnswered(q, answers)}
              className="press inline-flex min-h-11 items-center gap-1.5 rounded-control bg-red px-5 text-sm font-semibold text-white transition-colors hover:bg-red-dark disabled:opacity-40"
            >
              {isLast ? finishLabel : "Next"} <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
