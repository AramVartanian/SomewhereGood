import { plannedJsDay, weekdayName } from "./day";
import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, labelOf, whenLabel, WHO_OPTIONS } from "./options";
import type { PlanContext } from "./types";

export interface SummaryOptions {
  /** The weekday the shown plan is for ("Saturday"); wins when the settings point at another day. */
  dayName?: string | null;
  now?: Date;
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

function dayText(c: PlanContext, { dayName, now = new Date() }: SummaryOptions): string | null {
  const label = whenLabel(c.when);
  if (!dayName) return label;
  // No day set means today, so a plan for today adds nothing to the row.
  const settingsDay = weekdayName(plannedJsDay(c.when, now));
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

export interface DetailLabels {
  who: string | null;
  when: string | null;
  budget: string | null;
}

function peopleText(size: number): string {
  return `${size} ${size === 1 ? "person" : "people"}`;
}

/** What each details chip says. Null means unknown: the chip shows its neutral default. */
export function detailLabels(context: PlanContext): DetailLabels {
  const who = labelOf(WHO_OPTIONS, context.who);
  const size = context.size;
  let whoText = who;
  if (who && size) whoText = `${who} · ${size}`;
  else if (size) whoText = peopleText(size);
  return { who: whoText, when: whenLabel(context.when), budget: budgetText(context) };
}

/** One sentence for screen readers: the details as words, with no separator symbols. */
export function spokenSummary(context: PlanContext): string {
  const labels = detailLabels(context);
  const who = labelOf(WHO_OPTIONS, context.who);
  const spokenWho = [who, context.size ? peopleText(context.size) : null].filter(Boolean).join(", ");
  return `Planning for ${spokenWho || "Anyone"}, ${labels.when ?? "Any time"}, ${labels.budget ?? "Any budget"}`;
}
