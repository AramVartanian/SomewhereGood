import type { PlanContext } from "./types";
import { extractBudget } from "./extract/budget";
import { extractDay } from "./extract/day";
import { normalize } from "./extract/numbers";
import { extractSize } from "./extract/size";
import { extractWho } from "./extract/who";

export type ExtractedContext = Partial<Pick<PlanContext, "when" | "size" | "budgetChf" | "who">>;

/** The chat chips send 'My answer to "<question>": <option>'; the question is the planner's words, not the visitor's. */
const FOLLOW_UP_QUESTION = /^my answer to ".*?":/i;

/**
 * Reads day, group size, amount per person and who is coming from free text.
 * Pure and deterministic: it only returns what the text states plainly and
 * leaves a field out when unsure.
 */
export function extractContext(text: string, now: Date, timeZone?: string): ExtractedContext {
  const clean = normalize(text).replace(FOLLOW_UP_QUESTION, " ");
  // The day reader needs capitals for "Morgen"; the follow-up question is left out here too.
  const cased = text.normalize("NFC").replace(/\s+/g, " ").trim().replace(FOLLOW_UP_QUESTION, " ").trim();
  const size = extractSize(clean);
  const found: ExtractedContext = {
    when: extractDay(clean, now, cased, timeZone),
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
