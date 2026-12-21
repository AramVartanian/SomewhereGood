import { plannedJsDay, weekdayName } from "./day";
import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, labelOf, whenLabel, WHO_OPTIONS } from "./options";
import type { PlanContext } from "./types";

export interface SummaryOptions {
  /** The weekday the shown plan is for ("Saturday"); wins when the settings point at another day. */
  dayName?: string | null;
  now?: Date;
  /** The plan city's time zone. */
  timeZone?: string;
}

function sizeText(c: PlanContext): string | null {
  if (!c.size) return null;
  // "Just me" already says it.
  if (c.size === 1 && c.who === "solo") return null;
  return `${c.size} ${c.size === 1 ? "person" : "people"}`;
}

function budgetText(c: PlanContext): string | null {
  if (c.budgetChf) return `CHF ${c.budgetChf} each`;
  return labelOf(BUDGET_OPTIONS, c.budget);
}

function dayText(c: PlanContext, { dayName, now = new Date(), timeZone }: SummaryOptions): string | null {
  const label = whenLabel(c.when);
  if (!dayName) return label;
  // No day set means today, so a plan for today adds nothing to the row.
  const settingsDay = weekdayName(plannedJsDay(c.when, now, timeZone));
  return settingsDay === dayName ? label : dayName;
}

/** The parts of the settings row ("Friends · 6 people · Sunday · CHF 50 each"). */
export function summarizeContext(c: PlanContext, options: SummaryOptions = {}): string[] {
  return [
    labelOf(WHO_OPTIONS, c.who),
    sizeText(c),
    dayText(c, options),
    budgetText(c),
    labelOf(DISTANCE_OPTIONS, c.distance),
    labelOf(ENERGY_OPTIONS, c.energy),
  ].filter((x): x is string => Boolean(x));
}
