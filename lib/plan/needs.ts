import { BUDGET_OPTIONS, labelOf, whenLabel, WHO_OPTIONS } from "./options";
import type { PlanContext, Who } from "./types";

export interface NeedsOptions {
  /** The weekday the shown plan is for ("Sunday"), when known. */
  dayName?: string | null;
}

/** Plain words for each "who", beyond the option label itself. */
const WHO_WORDS: Record<Who, readonly string[]> = {
  friends: ["friends", "mates", "buddies", "with friends"],
  parents: ["parents", "with parents", "with my parents", "mum and dad", "mom and dad"],
  family: ["family", "with family", "with the family"],
  kids: ["kids", "children", "with kids", "with children", "family with kids"],
  partner: ["partner", "a date", "date", "with my partner", "couple"],
  solo: ["solo", "just me", "alone", "on my own"],
};

const PEOPLE_WORDS = "people|persons?|friends|guests|adults|kids|children|of us";
/** "6 people", "6 friends", "group of 6", "party of 6", "for 6", "for 6 people". */
const SIZE_PATTERNS = [
  new RegExp(`^(?:for\\s+)?(?:a\\s+)?(\\d{1,2})\\s+(?:${PEOPLE_WORDS})$`),
  /^(?:a\s+)?(?:group|party|table)\s+(?:of|for)\s+(\d{1,2})(?:\s+people)?$/,
  /^for\s+(\d{1,2})$/,
];

const RELATIVE_DAYS = ["today", "tonight", "tomorrow", "this weekend", "weekend", "this evening"];
const WEEKDAY_WORDS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const BUDGET_WORDS = ["budget", "on a budget", "budget-friendly", "budget friendly", "low budget", "affordable", "no limit", "free"];
/** "CHF 50", "about CHF 50 each", "under CHF 50 per person", "50 CHF". */
const AMOUNT = /^(?:(?:about|around|under|up to|max|max\.|less than|below|roughly|approx\.?)\s+)?(?:chf\s*\d+|\d+\s*chf)(?:\s+(?:each|pp|p\.p\.|per person|a head|per head))?$/;

function normalize(label: string): string {
  return label.trim().toLowerCase().replace(/\s+/g, " ");
}

function isWhoRepeat(part: string, c: PlanContext): boolean {
  if (!c.who) return false;
  const label = labelOf(WHO_OPTIONS, c.who)?.toLowerCase();
  return part === label || WHO_WORDS[c.who].includes(part);
}

function isSizeRepeat(part: string, c: PlanContext): boolean {
  if (!c.size) return false;
  return SIZE_PATTERNS.some((pattern) => {
    const match = pattern.exec(part);
    return match !== null && Number(match[1]) === c.size;
  });
}

function isDayRepeat(part: string, c: PlanContext, dayName: string | null): boolean {
  if (!c.when && !dayName) return false;
  if (RELATIVE_DAYS.includes(part)) return true;
  if (!WEEKDAY_WORDS.includes(part)) return part === whenLabel(c.when)?.toLowerCase();
  // A weekday counts only when it is the plan's day; another day is news.
  const known = (dayName ?? whenLabel(c.when) ?? "").toLowerCase();
  return part === known;
}

function isBudgetRepeat(part: string, c: PlanContext): boolean {
  if (!c.budget && !c.budgetChf) return false;
  if (part === labelOf(BUDGET_OPTIONS, c.budget)?.toLowerCase()) return true;
  return BUDGET_WORDS.includes(part) || AMOUNT.test(part);
}

function isRepeatPart(part: string, c: PlanContext, dayName: string | null): boolean {
  return isWhoRepeat(part, c) || isSizeRepeat(part, c) || isDayRepeat(part, c, dayName) || isBudgetRepeat(part, c);
}

/** "3 friends" restates both who and how many. */
function isWhoAndSize(part: string, c: PlanContext): boolean {
  const match = /^(\d{1,2})\s+(.+)$/.exec(part);
  if (!match || !c.size || !c.who || Number(match[1]) !== c.size) return false;
  return WHO_WORDS[c.who].includes(match[2]) || match[2] === labelOf(WHO_OPTIONS, c.who)?.toLowerCase();
}

function isRestatement(label: string, c: PlanContext, dayName: string | null): boolean {
  const parts = normalize(label)
    .split(/\s*(?:,|·|\+|&|\band\b)\s*/)
    .filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => isRepeatPart(part, c, dayName) || isWhoAndSize(part, c));
}

/**
 * The planner's need labels without the ones that only restate who, group size, day or budget
 * from the settings. A label that adds something stays ("Rooftop dinner for 6"), and so does
 * any restatement the settings cannot show (unknown or different values): when unsure, keep it.
 */
export function withoutContextRepeats(needs: readonly string[], context: PlanContext, options: NeedsOptions = {}): string[] {
  const dayName = options.dayName ?? null;
  return needs.map((n) => n.trim()).filter((need) => need.length > 0 && !isRestatement(need, context, dayName));
}
