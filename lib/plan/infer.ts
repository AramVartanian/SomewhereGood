import { extractContext } from "./extract";
import type { Budget, PlanContext, When, Who } from "./types";

/** The details of a request that can be read from the text. Distance and energy are never guessed. */
export type InferredContext = Partial<Pick<PlanContext, "who" | "size" | "budget" | "budgetChf" | "when">>;

export type ContextKey = keyof PlanContext;

export const MIN_SIZE = 1;
export const MAX_SIZE = 20;
const PARTNER_SIZE = 2;
const SOLO_SIZE = 1;

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NUMBER = `(\\d+|${Object.keys(NUMBER_WORDS).join("|")})`;

type Rule<V> = [RegExp, V];

/** "her boyfriend" is someone else's partner, not the group. */
/** "child free", "kid-friendly" and "family friendly" describe a place, not who is coming. */
const NOT_A_GROUP = "(?!(?:-| )(?:free|friendly)\\b)";

const PARTNER = "(?<!\\b(?:her|his|their|your)\\s)(?<!ex-)\\b(?:partner|girlfriend|boyfriend|wife|husband)\\b(?!['’]s\\b)";

const WHO_RULES: Rule<Who>[] = [
  [/\b(parents?|mum|mom|mother|father|dad|(?<!brother-|sister-)in-laws?|eltern|mutter|vater|mama|papa|schwiegereltern)\b/, "parents"],
  [new RegExp(`\\b(kids?|children|child|toddlers?|babies|baby|kinder|kindern)\\b${NOT_A_GROUP}`), "kids"],
  [new RegExp(`\\b(family|familie)\\b${NOT_A_GROUP}`), "family"],
  [new RegExp(`(?<!save the |to |which |what )\\bdate\\b(?! (?:of|range)\\b)|\\banniversary\\b|${PARTNER}`), "partner"],
  [/\b(friends?|mates|colleagues|coworkers|freunde|freunden|kollegen)\b|\bgirls['’]? night\b/, "friends"],
  [/\b(alone|solo|allein|by myself|just me)\b/, "solo"],
];

const WHEN_RULES: Rule<When>[] = [
  [/\b(tonight|this evening|heute abend)\b/, "tonight"],
  [/\b(today|right now|this afternoon|heute)\b/, "now"],
  [/\b(tomorrow|(?<!guten )morgen)\b/, "tomorrow"],
  [/\b(weekend|saturday|sunday|wochenende|samstag|sonntag)\b/, "weekend"],
];

const FREE_TIME_WORDS = "time|afternoon|evening|morning|day|days|weekend|night|hour|hours|tonight|today|tomorrow|now";
/** "gluten free", "sugar-free" and "feel free" are not about money. */
const NOT_FREE_OF_COST = "(?<![\\w-])(?<!(?:i'm|im|we're|am|are|feel|gluten|sugar|dairy|alcohol|lactose|nut|fat|smoke|car|child|kid|tax) )";
const BUDGET_RULES: Rule<Budget>[] = [
  [new RegExp(`${NOT_FREE_OF_COST}\\bfree\\b(?! (?:${FREE_TIME_WORDS}|from)\\b)|\\b(gratis|kostenlos)\\b`), "0"],
  [/\b(cheap|low-key|low key|on a budget|budget[- ]friendly|low budget|günstig)\b/, "30"],
  [/\b(fancy|splurge|special occasion|luxury|upscale|expensive)\b/, "999"],
];

const NEGATIONS = new Set([
  "not", "no", "nothing", "don't", "dont", "doesn't", "doesnt", "isn't", "isnt", "aren't", "won't", "wouldn't", "can't", "cannot", "never",
  "without", "nicht", "kein", "keine", "keinen", "ohne", "nie",
]);
/** Words that turn a day or a price into something else than what is wanted. */
const CONTRAST = new Set(["but", "except", "instead", "than", "less", "rather", "unless"]);
/** "next weekend" is not what the This weekend chip means. */
const NEXT = new Set(["next", "nächstes", "nächsten", "nächste", "übernächstes", "übernächsten"]);
const NEGATION_WINDOW = 3;
const CLAUSE_BREAK = /[,.;:!?()]/;

const AMOUNT = /(?:\b(?:chf|fr)\.?\s*(\d+)|\b(\d+)\s*(?:chf|francs?|fr)\b|\bfrancs?\s*(\d+))/;
const BUDGET_SMALL = 30;
const BUDGET_MEDIUM = 80;

const GROUP_NOUNS = "friends|mates|colleagues|coworkers|kids|children|girls|guys";
const SIZE_WITH_COMPANY = new RegExp(`\\bwith ${NUMBER} (?:${GROUP_NOUNS})\\b`);
const SIZE_EXPLICIT = [
  new RegExp(`\\b${NUMBER} of us\\b`),
  new RegExp(`\\b${NUMBER} (?:people|persons|guests)\\b`),
  new RegExp(`\\bfor ${NUMBER}\\b(?!\\s*(?:-|–|to)\\s*\\d)(?! (?:hours?|days?|nights?|mins?|minutes?|h|francs?|chf|fr|euros?|each|adults?|kids?|children)\\b)`),
];

function clampSize(n: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
}

function toNumber(token: string): number {
  return NUMBER_WORDS[token] ?? Number(token);
}

function normalise(text: string): string {
  return text.replace(/’/g, "'");
}

/** Any "...n't" contraction is a negation, whatever the verb. */
function isVetoWord(word: string, vetoes: ReadonlySet<string>): boolean {
  return vetoes.has(word) || (vetoes === NEGATIONS && word.endsWith("n't"));
}

/** "the weekend after next" is not this weekend. */
function followedByAfterNext(text: string, index: number): boolean {
  return /^\S+\s+after next\b/.test(normalise(text.slice(index)));
}

/** True when a word from `vetoes` sits within a few words before the match, in the same clause. */
function vetoedBefore(text: string, index: number, vetoes: ReadonlySet<string>): boolean {
  const clause = normalise(text.slice(0, index)).split(CLAUSE_BREAK).pop() ?? "";
  return clause.split(/\s+/).filter(Boolean).slice(-NEGATION_WINDOW).some((w) => isVetoWord(w, vetoes));
}

/** True when any veto word is anywhere in the match's clause, before or after it. */
function vetoedInClause(text: string, index: number, vetoes: ReadonlySet<string>): boolean {
  const before = normalise(text.slice(0, index)).split(CLAUSE_BREAK).pop() ?? "";
  const after = normalise(text.slice(index)).split(CLAUSE_BREAK)[0] ?? "";
  return `${before} ${after}`.split(/\s+/).some((w) => isVetoWord(w, vetoes));
}

type Veto = (text: string, index: number) => boolean;

const VETO_BEFORE_NEGATION: Veto = (t, i) => vetoedBefore(t, i, NEGATIONS);
const VETO_WHEN: Veto = (t, i) => vetoedBefore(t, i, NEGATIONS) || vetoedBefore(t, i, CONTRAST) || vetoedBefore(t, i, NEXT) || followedByAfterNext(t, i);
/** Budget words are vetoed by a negation or comparison anywhere in their clause. */
const VETO_BUDGET: Veto = (t, i) => vetoedInClause(t, i, NEGATIONS) || vetoedInClause(t, i, CONTRAST);

/** Every value whose rule matches somewhere that is not vetoed. */
function matchedValues<V>(text: string, rules: Rule<V>[], veto: Veto): Set<V> {
  const found = new Set<V>();
  for (const [pattern, value] of rules) {
    const global = new RegExp(pattern.source, "g");
    for (const m of text.matchAll(global)) {
      if (!veto(text, m.index)) found.add(value);
    }
  }
  return found;
}

/** The one value all matching rules agree on, or undefined when none match or they disagree. */
function uniqueMatch<V>(text: string, rules: Rule<V>[], veto: Veto): V | undefined {
  const found = matchedValues(text, rules, veto);
  return found.size === 1 ? [...found][0] : undefined;
}

function inferWho(text: string): Who | undefined {
  const found = matchedValues(text, WHO_RULES, VETO_BEFORE_NEGATION);
  if (found.has("kids") && found.has("family") && found.size === 2) return "kids";
  return found.size === 1 ? [...found][0] : undefined;
}

function inferWhen(text: string): When | undefined {
  const found = matchedValues(text, WHEN_RULES, VETO_WHEN);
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
  return uniqueMatch(text, BUDGET_RULES, VETO_BUDGET);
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
 * Everything the start card reads from the text: the keyword rules above, then
 * the stricter reader the server also applies to a first plan, which wins where
 * it names a value (a weekday, a group size, an amount per person). So the card
 * shows what the planner will see. A typed amount replaces the budget bucket.
 */
export function readContext(text: string, now: Date): InferredContext {
  const typed = extractContext(text, now);
  const merged: InferredContext = { ...inferContext(text), ...typed };
  if (!typed.budgetChf) return merged;
  return Object.fromEntries(Object.entries(merged).filter(([key]) => key !== "budget")) as InferredContext;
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
