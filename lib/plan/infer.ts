import type { Budget, PlanContext, When, Who } from "./types";

/** The details of a request that can be read from the text. Distance and energy are never guessed. */
export type InferredContext = Partial<Pick<PlanContext, "who" | "size" | "budget" | "when">>;

export type ContextKey = keyof PlanContext;

export const MIN_SIZE = 1;
export const MAX_SIZE = 20;
const PARTNER_SIZE = 2;
const SOLO_SIZE = 1;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NUMBER = `(\\d+|${Object.keys(NUMBER_WORDS).join("|")})`;

type Rule<V> = [RegExp, V];

const WHO_RULES: Rule<Who>[] = [
  [/\b(parents?|mum|mom|mother|father|dad|in-laws?|eltern)\b/, "parents"],
  [/\b(kids?|children|child|toddlers?|babies|baby|kinder|kindern)\b/, "kids"],
  [/\b(family|familie)\b/, "family"],
  [/\b(dates?|partner|girlfriend|boyfriend|wife|husband|anniversary)\b/, "partner"],
  [/\b(friends?|mates|colleagues|coworkers|freunde|freunden|kollegen)\b|\bgirls['’]? night\b/, "friends"],
  [/\b(alone|solo|allein|by myself|just me)\b/, "solo"],
];

const WHEN_RULES: Rule<When>[] = [
  [/\b(tonight|this evening|heute abend)\b/, "tonight"],
  [/\b(today|right now|this afternoon|heute)\b/, "now"],
  [/\b(tomorrow|morgen)\b/, "tomorrow"],
  [/\b(weekend|saturday|sunday|wochenende|samstag|sonntag)\b/, "weekend"],
];

const FREE_TIME_WORDS = "time|afternoon|evening|morning|day|days|weekend|night|hour|hours";
const BUDGET_RULES: Rule<Budget>[] = [
  [new RegExp(`(?<!feel )\\bfree\\b(?! (${FREE_TIME_WORDS})\\b)|\\b(gratis|kostenlos)\\b`), "0"],
  [/\b(cheap|low-key|low key|budget|günstig)\b/, "30"],
  [/\b(fancy|splurge|treat|special occasion|luxury)\b/, "999"],
];

const AMOUNT = /(?:\b(?:chf|fr)\.?\s*(\d+)|\b(\d+)\s*(?:chf|francs?|fr)\b|\bfrancs?\s*(\d+))/;
const BUDGET_SMALL = 30;
const BUDGET_MEDIUM = 80;

const GROUP_NOUNS = "friends|mates|colleagues|coworkers|kids|children|girls|guys";
const SIZE_WITH_COMPANY = new RegExp(`\\bwith ${NUMBER} (?:${GROUP_NOUNS})\\b`);
const SIZE_EXPLICIT = [
  new RegExp(`\\b${NUMBER} of us\\b`),
  new RegExp(`\\b${NUMBER} (?:people|persons|guests)\\b`),
  new RegExp(`\\bfor ${NUMBER}\\b(?! (?:hours?|days?|nights?|mins?|minutes?|h)\\b)`),
];

function clampSize(n: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
}

function toNumber(token: string): number {
  return NUMBER_WORDS[token] ?? Number(token);
}

/** The one value all matching rules agree on, or undefined when none match or they disagree. */
function uniqueMatch<V>(text: string, rules: Rule<V>[]): V | undefined {
  const found = new Set(rules.filter(([pattern]) => pattern.test(text)).map(([, value]) => value));
  return found.size === 1 ? [...found][0] : undefined;
}

function inferWho(text: string): Who | undefined {
  const found = WHO_RULES.filter(([pattern]) => pattern.test(text)).map(([, value]) => value);
  const unique = new Set(found);
  if (unique.has("kids") && unique.has("family") && unique.size === 2) return "kids";
  return unique.size === 1 ? found[0] : undefined;
}

function inferWhen(text: string): When | undefined {
  const found = new Set(WHEN_RULES.filter(([pattern]) => pattern.test(text)).map(([, value]) => value));
  if (found.has("tonight")) found.delete("now");
  return found.size === 1 ? [...found][0] : undefined;
}

function bucketFor(amount: number): Budget {
  if (amount <= BUDGET_SMALL) return "30";
  if (amount <= BUDGET_MEDIUM) return "80";
  return "999";
}

function inferBudget(text: string): Budget | undefined {
  const amount = AMOUNT.exec(text);
  const digits = amount?.slice(1).find((g) => g !== undefined);
  if (digits !== undefined) return bucketFor(Number(digits));
  return uniqueMatch(text, BUDGET_RULES);
}

function inferSize(text: string, who: Who | undefined): number | undefined {
  for (const pattern of SIZE_EXPLICIT) {
    const match = pattern.exec(text);
    if (match) return clampSize(toNumber(match[1]));
  }
  const company = SIZE_WITH_COMPANY.exec(text);
  if (company) return clampSize(toNumber(company[1]) + 1);
  if (who === "partner") return PARTNER_SIZE;
  if (who === "solo") return SOLO_SIZE;
  return undefined;
}

/**
 * Reads who, how many, when and budget out of a free-text request with plain
 * keyword rules (English and common German words). Anything unclear is left out.
 */
export function inferContext(text: string): InferredContext {
  const lower = text.toLowerCase();
  if (!lower.trim()) return {};
  const who = inferWho(lower);
  const entries: [keyof InferredContext, string | number | undefined][] = [
    ["who", who],
    ["size", inferSize(lower, who)],
    ["when", inferWhen(lower)],
    ["budget", inferBudget(lower)],
  ];
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined));
}

/**
 * Fills the keys the person has not touched from the inferred values.
 * `manual` should hold only what the person chose by hand (other keys null), so a
 * value that the text stops implying disappears again. Touched keys always win,
 * including ones the person cleared on purpose.
 */
export function mergeInferred(manual: PlanContext, inferred: InferredContext, touched: ReadonlySet<ContextKey>): PlanContext {
  const next = { ...manual };
  for (const key of Object.keys(inferred) as (keyof InferredContext)[]) {
    if (touched.has(key)) continue;
    Object.assign(next, { [key]: inferred[key] });
  }
  return next;
}
