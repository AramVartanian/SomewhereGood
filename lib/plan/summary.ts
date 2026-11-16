import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, labelOf, WHEN_OPTIONS, WHO_OPTIONS } from "./options";
import type { PlanContext } from "./types";

export interface DetailLabels {
  who: string | null;
  when: string | null;
  budget: string | null;
}

/** What each details chip says. Null means unknown: the chip shows its neutral default. */
export function detailLabels(context: PlanContext): DetailLabels {
  const who = labelOf(WHO_OPTIONS, context.who);
  const size = context.size;
  let whoText = who;
  if (who && size) whoText = `${who} · ${size}`;
  else if (size) whoText = `${size} ${size === 1 ? "person" : "people"}`;
  return {
    who: whoText,
    when: labelOf(WHEN_OPTIONS, context.when),
    budget: labelOf(BUDGET_OPTIONS, context.budget),
  };
}

function peopleText(size: number): string {
  return `${size} ${size === 1 ? "person" : "people"}`;
}

/** One sentence for screen readers: the details as words, with no separator symbols. */
export function spokenSummary(context: PlanContext): string {
  const labels = detailLabels(context);
  const who = labelOf(WHO_OPTIONS, context.who);
  const spokenWho = [who, context.size ? peopleText(context.size) : null].filter(Boolean).join(", ");
  return `Planning for ${spokenWho || "Anyone"}, ${labels.when ?? "Any time"}, ${labels.budget ?? "Any budget"}`;
}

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
