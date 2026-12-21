import { extractContext, hasExtracted, mergeExtracted } from "./extract";
import type { ValidPlanRequest } from "./request";
import type { PlanContext } from "./types";

/**
 * What the request text names (day, size, amount, who) wins over the settings,
 * so the planner sees what the page shows. Only for a first plan: on a
 * refinement the page owns the settings and has already applied what the
 * visitor typed (see contextForRefinement), so the server reads nothing.
 */
export function withTypedContext(input: ValidPlanRequest, now: Date): ValidPlanRequest {
  if (input.previousSearchId) return input;
  const context = mergeExtracted(input.context, extractContext(input.request, now));
  return { ...input, context };
}

/** How a refinement was sent: typed in the chat, a follow-up option chosen, or a card or chat action. */
export type SendKind = "typed" | "answer" | "action";

export interface RefinementSend {
  /** What the chat shows: the typed text, the chosen option, or the action label. */
  display: string;
  /** What the planner gets. */
  request: string;
  kind: SendKind;
}

/**
 * The settings for a refinement. A typed message is read in full; a follow-up
 * answer only by the option chosen, not the canned sentence around it; a card
 * action never, since place names can hold day names ("Café Sonntag").
 * Returns the same object when nothing is named.
 */
export function contextForRefinement(settings: PlanContext, send: RefinementSend, now: Date, timeZone?: string): PlanContext {
  if (send.kind === "action") return settings;
  const typed = extractContext(send.kind === "typed" ? send.request : send.display, now, timeZone);
  return hasExtracted(typed) ? mergeExtracted(settings, typed) : settings;
}
