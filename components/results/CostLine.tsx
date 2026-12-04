import { Wallet } from "lucide-react";
import { costLine, estimateCost } from "@/lib/plan/cost";
import type { Plan, PlanContext } from "@/lib/plan/types";

interface CostLineProps {
  plan: Plan;
  context: PlanContext | null;
}

/** What the plan adds up to per person, with a short note on where the figures come from. */
export function CostLine({ plan, context }: CostLineProps) {
  const line = costLine(estimateCost(plan), context);
  if (!line) return null;
  return (
    <div className="mt-3 text-sm text-ink" data-testid="plan-cost">
      <p className="inline-flex items-start gap-1.5">
        <Wallet size={15} strokeWidth={1.5} className="mt-0.5 flex-none text-red" aria-hidden="true" />
        <span>{line}</span>
      </p>
      <details className="mt-1 pl-[21px] text-muted">
        <summary className="w-fit cursor-pointer text-xs font-medium underline-offset-2 hover:underline">How we estimate</summary>
        <p className="mt-1 max-w-[560px] text-xs leading-relaxed">
          We add up the main stops using Google&rsquo;s price information for each place, per person. Where Google only gives a price level, we turn it into a typical Zurich range. It is a guide, not a quote.
        </p>
      </details>
    </div>
  );
}
