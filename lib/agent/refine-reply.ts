import type { Plan } from "@/lib/plan/types";
import { walkLimitFromText } from "./walk-limit";

/**
 * A refinement whose plan did not change must not claim that it did. These
 * helpers decide that on the server, without a model call.
 */

const CHANGE_WORD =
  /\b(?:change|swap|replace|less|more|closer|nearer|cheaper|earlier|later|add|remove|instead|drop|skip|fewer|shorter|different|another|move|indoor|outdoor)\b/i;
const QUESTION_START = /^(?:which|what|how|where|when|who|why|is|are|can|could|do|does|should|will|would)\b/i;
const CLOSER_WORD = /\b(?:closer|nearer|walk\w*|distance|shorter|stroller|slow\w*)\b/i;
const CHEAPER_WORD = /\b(?:cheaper|budget|price\w*|cost\w*|expensive|francs?|chf)\b/i;

/** Plain lines for a plan that stayed the same. */
export const UNCHANGED_REPLY = {
  closer: "I could not find a closer set of places that still fits, so the plan is the same. You could widen the area or drop a stop.",
  cheaper: "I could not find cheaper places that still fit, so the plan is the same. You could raise the budget a little or drop a stop.",
  other: "I could not find places that fit that better, so the plan is the same. You could widen the area or drop a stop.",
} as const;

function mainIds(plan: Plan): string[] {
  return plan.sections.map((s) => s.places.find((p) => p.isMain)?.id ?? s.places[0]?.id ?? "");
}

function stopKeys(plan: Plan): string[] {
  return plan.timeline.map((t) => `${t.time}|${t.placeId}`);
}

const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

/** Same main place in every section, in the same order, and the same timeline times. Text and alternatives do not count. */
export function planUnchanged(before: Plan, after: Plan): boolean {
  return sameList(mainIds(before), mainIds(after)) && sameList(stopKeys(before), stopKeys(after));
}

/** A question that asks for nothing to change: ends with a question mark or starts with a question word, and has no change word. */
export function isQuestion(text: string): boolean {
  const clean = text.trim();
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
  if (!asksForChange(message) || !planUnchanged(previous, refined)) return refined;
  return { ...refined, reply: unchangedLine(message) };
}
