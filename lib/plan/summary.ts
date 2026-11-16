import { BUDGET_OPTIONS, labelOf, WHEN_OPTIONS, WHO_OPTIONS } from "./options";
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
