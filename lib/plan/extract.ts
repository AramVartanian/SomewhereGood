import type { PlanContext } from "./types";
import { extractBudget } from "./extract/budget";
import { extractDay } from "./extract/day";
import { normalize } from "./extract/numbers";
import { extractSize } from "./extract/size";
import { extractWho } from "./extract/who";

export type ExtractedContext = Partial<Pick<PlanContext, "when" | "size" | "budgetChf" | "who">>;

/** The chat chips send 'My answer to "<question>": <option>'; the question is the planner's words, not the visitor's. */
const FOLLOW_UP_QUESTION = /^my answer to ".*?":/;

/**
 * Reads day, group size, amount per person and who is coming from free text.
 * Pure and deterministic: it only returns what the text states plainly and
 * leaves a field out when unsure.
 */
export function extractContext(text: string, now: Date): ExtractedContext {
  const clean = normalize(text).replace(FOLLOW_UP_QUESTION, " ");
  const size = extractSize(clean);
  const found: ExtractedContext = {
    when: extractDay(clean, now),
    size,
    budgetChf: extractBudget(clean, size),
    who: extractWho(clean),
  };
  return Object.fromEntries(Object.entries(found).filter(([, value]) => value !== null)) as ExtractedContext;
}

export function hasExtracted(extracted: ExtractedContext): boolean {
  return Object.keys(extracted).length > 0;
}

/** What was typed wins over the settings for the fields it names; a typed amount keeps the budget bucket as it is. */
export function mergeExtracted(context: PlanContext, extracted: ExtractedContext): PlanContext {
  const named = Object.fromEntries(Object.entries(extracted).filter(([, value]) => value !== undefined && value !== null));
  return { ...context, ...named };
}
