import { RAIN_SWITCH } from "@/lib/plan/rain";
import type { Plan } from "@/lib/plan/types";
import { walkLimitFromText } from "./walk-limit";

/**
 * A refinement whose plan did not change must not claim that it did. These
 * helpers decide that on the server, without a model call.
 */

const CHANGE_WORD =
  /\b(?:change|swap|replace|less|more|closer|nearer|cheaper|earlier|later|add|remove|instead|drop|skip|fewer|shorter|different|another|move|indoor|outdoor)\b/i;
const QUESTION_START = /^(?:which|what|how|where|when|who|why|is|are|can|could|do|does|should|will|would)\b/i;
/** Asking about the plan: "Which is cheaper, the museum or the boat?" is a question even with a change word in it. */
const ASKING_START = /^(?:which|what|how|is|are|does|do|can|where|when)\b/i;
/** "Can you make it cheaper?" and "Can we add a stop?" are polite requests, not questions about the plan. */
const POLITE_REQUEST = /^can\s+(?:you|we)\b/i;
const CLOSER_WORD = /\b(?:closer|nearer|walk\w*|distance|shorter|stroller|slow\w*)\b/i;
const CHEAPER_WORD = /\b(?:cheaper|budget|price\w*|cost\w*|expensive|francs?|chf)\b/i;

/** Plain lines for a plan that stayed the same. */
export const UNCHANGED_REPLY = {
  closer: "I could not find a closer set of places that still fits, so the plan is the same. You could widen the area or drop a stop.",
  cheaper: "I could not find cheaper places that still fit, so the plan is the same. You could raise the budget a little or drop a stop.",
  other: "I could not find places that fit that better, so the plan is the same. You could widen the area or drop a stop.",
} as const;

type Section = Plan["sections"][number];

function mainId(section: Section): string {
  return section.places.find((p) => p.isMain)?.id ?? section.places[0]?.id ?? "";
}

function mainIds(plan: Plan): string[] {
  return plan.sections.map(mainId);
}

/** The alternatives of each section, in order, as one key per section. */
function alternativeIds(plan: Plan): string[] {
  return plan.sections.map((s) => {
    const main = mainId(s);
    return s.places.filter((p) => p.id !== main).map((p) => p.id).join(",");
  });
}

function stopKeys(plan: Plan): string[] {
  return plan.timeline.map((t) => `${t.time}|${t.placeId}`);
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** Same title, same main place and alternatives in every section, in the same order, and the same timeline times. Other text does not count. */
export function planUnchanged(before: Plan, after: Plan): boolean {
  return (
    before.title === after.title &&
    sameList(mainIds(before), mainIds(after)) &&
    sameList(alternativeIds(before), alternativeIds(after)) &&
    sameList(stopKeys(before), stopKeys(after))
  );
}

/**
 * A question that asks for nothing to change: ends with a question mark or starts with a question word, and has no change word.
 * A message that starts with a question word and ends with a question mark is a question even with a change word, unless it is a polite request.
 */
export function isQuestion(text: string): boolean {
  const clean = text.trim();
  if (clean.endsWith("?") && ASKING_START.test(clean) && !POLITE_REQUEST.test(clean)) return true;
  return (clean.endsWith("?") || QUESTION_START.test(clean)) && !CHANGE_WORD.test(clean);
}

/** True only on clear evidence that the visitor asked for a change; when unsure, false. */
export function asksForChange(text: string): boolean {
  if (isQuestion(text)) return false;
  return CHANGE_WORD.test(text) || walkLimitFromText(text) !== null;
}

function unchangedLine(text: string): string {
  if (CLOSER_WORD.test(text)) return UNCHANGED_REPLY.closer;
  if (CHEAPER_WORD.test(text)) return UNCHANGED_REPLY.cheaper;
  return UNCHANGED_REPLY.other;
}

/**
 * The refined plan, with its reply replaced by a plain line when the visitor
 * asked for a change and the places and times stayed the same. Follow-ups stay.
 */
export function honestRefinement(previous: Plan, refined: Plan, message: string): Plan {
  // The rain switch has its own reply from the planner; a same-looking plan can mean nothing outdoor was in it.
  if (message.trim() === RAIN_SWITCH.request) return refined;
  if (!asksForChange(message) || !planUnchanged(previous, refined)) return refined;
  return { ...refined, reply: unchangedLine(message) };
}
