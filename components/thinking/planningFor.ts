import { withoutContextRepeats } from "@/lib/plan/needs";
import { summarizeContext } from "@/lib/plan/summary";
import type { PlanContext } from "@/lib/plan/types";

/** The chips under "Planning for": what the person told us, then the planner's own tags that add something new. */
export function planningChips(context: PlanContext, needs: readonly string[]): string[] {
  const seen = new Set<string>();
  return [...summarizeContext(context), ...withoutContextRepeats(needs, context)].filter((chip) => {
    const key = chip.toLowerCase();
    if (!chip || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
