import { Check } from "lucide-react";
import { summarizeContext } from "@/lib/plan/summary";
import type { PlanContext } from "@/lib/plan/types";
import { EMPTY_CONTEXT } from "@/lib/plan/url";

interface UnderstoodLineProps {
  /** What was read from the text, nothing picked by hand. */
  extracted: Partial<PlanContext>;
  className?: string;
}

/** A quiet line with what we read from the text ("6 people · Sunday · CHF 50 each"); nothing when we read nothing. */
export function UnderstoodLine({ extracted, className = "" }: UnderstoodLineProps) {
  const parts = summarizeContext({ ...EMPTY_CONTEXT, ...extracted });
  if (!parts.length) return null;
  return (
    <p data-testid="understood" aria-live="polite" className={`mt-1 flex items-center gap-1.5 text-xs text-muted ${className}`}>
      <Check size={14} strokeWidth={1.5} className="flex-none text-red" aria-hidden="true" />
      <span className="sr-only">We understood: </span>
      <span className="truncate">{parts.join(" · ")}</span>
    </p>
  );
}
