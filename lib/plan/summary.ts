import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, labelOf, WHEN_OPTIONS, WHO_OPTIONS } from "./options";
import type { PlanContext } from "./types";

/** The answers in a context as short readable labels ("Friends", "3 people", "Tonight"). */
export function summarizeContext(c: PlanContext): string[] {
  return [
    labelOf(WHO_OPTIONS, c.who),
    c.size ? `${c.size} ${c.size === 1 ? "person" : "people"}` : null,
    labelOf(WHEN_OPTIONS, c.when),
    labelOf(BUDGET_OPTIONS, c.budget),
    labelOf(DISTANCE_OPTIONS, c.distance),
    labelOf(ENERGY_OPTIONS, c.energy),
  ].filter((x): x is string => Boolean(x));
}
