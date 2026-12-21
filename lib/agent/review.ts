import { priceLevelNumber } from "@/lib/places/mapping";
import type { PlaceRecord } from "@/lib/places/types";
import { budgetLimit, priceText } from "@/lib/plan/cost";
import type { Plan, PlanContext, PlanPlace } from "@/lib/plan/types";
import { VAGUE_WALK_MINUTES, type TextWalkLimit } from "./walk-limit";

/** Where a walking limit came from: the stay central setting, a number in the request, or a wish for short walks. */
export type WalkSource = "setting" | "request" | "vague";

/**
 * Hard limits the server can check by itself: the settings the visitor chose
 * plus a walking limit stated in the request text.
 */
export interface ReviewLimits {
  /** Highest Google price level (0 free to 4 very expensive) a first pick may have; null for no limit. */
  maxPriceLevel: number | null;
  /** The budget per person in CHF the price level comes from (typed amount first, else the bucket); null for none. */
  budgetChf?: number | null;
  /** Longest estimated walk between two timeline stops, in minutes; null for no limit. */
  maxWalkMinutes: number | null;
  /** Where maxWalkMinutes came from; null when there is no walking limit. */
  walkSource?: WalkSource | null;
}

/** One broken limit, with the plan's own names and the size of the miss. */
export type ReviewIssue =
  | { kind: "closed"; placeId: string; placeName: string; time: string; opensAt: string | null }
  | { kind: "budget"; placeId: string; placeName: string; price: string | null; priceText: string | null; budgetChf: number | null; maxLevel: number; inChf?: boolean }
  | { kind: "walk"; fromId: string; fromName: string; toId: string; toName: string; minutes: number; limit: number; source: WalkSource };

/** Highest Google price level an amount per person allows, from the Zurich ranges in lib/plan/cost.ts; above the last, no limit. */
const AMOUNT_MAX_LEVEL: readonly { upTo: number; level: number }[] = [
  { upTo: 25, level: 1 },
  { upTo: 50, level: 2 },
  { upTo: 90, level: 3 },
];
const BUDGET_ALLOWS: Readonly<Record<number, string>> = { 1: "Free or $", 2: "up to $$", 3: "up to $$$" };
/** The "stay central" setting says about 10 minutes; an estimate above this is clearly beyond it. */
const CENTRAL_MAX_WALK_MINUTES = 15;
const CENTRAL_DISTANCE = "10";
/** Under this many minutes a short tram or bus ride may join two stops. */
export const TIGHT_WALK_MINUTES = 10;

function walkRule(context: PlanContext, text: TextWalkLimit | null): { minutes: number; source: WalkSource } | null {
  const rules = [
    ...(text?.kind === "minutes" ? [{ minutes: text.minutes, source: "request" as const }] : []),
    ...(text?.kind === "vague" ? [{ minutes: VAGUE_WALK_MINUTES, source: "vague" as const }] : []),
    ...(context.distance === CENTRAL_DISTANCE ? [{ minutes: CENTRAL_MAX_WALK_MINUTES, source: "setting" as const }] : []),
  ];
  // The strictest rule wins; on a tie the visitor's own words come first.
  return rules.reduce<(typeof rules)[number] | null>((best, rule) => (!best || rule.minutes < best.minutes ? rule : best), null);
}

/** The price level for an amount; the bucket "0" (free or almost free) gives level 1, so $ places are allowed. */
function maxLevelFor(amount: number | null): number | null {
  if (amount === null) return null;
  return AMOUNT_MAX_LEVEL.find((step) => amount <= step.upTo)?.level ?? null;
}

/**
 * Limits from the settings plus a walking limit stated in words (see walk-limit.ts).
 * The budget is the same one the cost line judges against: the typed amount first, else the bucket.
 */
export function limitsFor(context: PlanContext, textWalk: TextWalkLimit | null = null): ReviewLimits {
  const walk = walkRule(context, textWalk);
  const budgetChf = budgetLimit(context);
  return {
    maxPriceLevel: maxLevelFor(budgetChf),
    budgetChf,
    maxWalkMinutes: walk?.minutes ?? null,
    walkSource: walk?.source ?? null,
  };
}

export interface ReviewContext {
  limits: ReviewLimits;
  allowed: ReadonlyMap<string, PlaceRecord>;
  /** Places the visitor pinned are theirs to keep, whatever they cost. */
  pinnedPlaceIds: readonly string[];
  /** The short ref the model knows a place by. */
  refFor: (placeId: string) => string;
}

function closedStops(plan: Plan, places: ReadonlyMap<string, PlanPlace>): ReviewIssue[] {
  return plan.timeline.flatMap((stop) => {
    const place = places.get(stop.placeId);
    if (!place || place.openAtPlannedTime !== false) return [];
    return [{ kind: "closed" as const, placeId: place.id, placeName: place.name, time: stop.time, opensAt: place.opensAt }];
  });
}

function overBudget(plan: Plan, ctx: ReviewContext): ReviewIssue[] {
  const max = ctx.limits.maxPriceLevel;
  if (max === null) return [];
  const mains = plan.sections.flatMap((s) => s.places.filter((p) => p.isMain && !ctx.pinnedPlaceIds.includes(p.id)));
  return mains.flatMap((place) => {
    const level = priceLevelNumber(ctx.allowed.get(place.id)?.priceLevel ?? null);
    if (level === null || level <= max) return [];
    return [
      { kind: "budget" as const, placeId: place.id, placeName: place.name, price: place.price, priceText: priceText(place), budgetChf: ctx.limits.budgetChf ?? null, maxLevel: max, ...(place.inChf === false ? { inChf: false } : {}) },
    ];
  });
}

function longWalks(plan: Plan, limits: ReviewLimits): ReviewIssue[] {
  const max = limits.maxWalkMinutes;
  if (max === null) return [];
  const source = limits.walkSource ?? "setting";
  return plan.timeline.flatMap((stop, i) => {
    const minutes = stop.minutesFromPrevious;
    if (i === 0 || minutes === null || minutes <= max) return [];
    const prev = plan.timeline[i - 1];
    return [{ kind: "walk" as const, fromId: prev.placeId, fromName: prev.placeName, toId: stop.placeId, toName: stop.placeName, minutes, limit: max, source }];
  });
}

/**
 * What in a validated plan breaks a hard limit: a timeline stop that Google
 * says is closed at its planned time, a first pick above the budget setting,
 * or stops too far apart for the walking limit. Empty when the plan is fine.
 * Unknown hours and prices are never reported.
 */
export function findIssues(plan: Plan, ctx: ReviewContext): ReviewIssue[] {
  const places = new Map(plan.sections.flatMap((s) => s.places).map((p) => [p.id, p]));
  return [...closedStops(plan, places), ...overBudget(plan, ctx), ...longWalks(plan, ctx.limits)];
}

const WALK_REASON: Readonly<Record<WalkSource, (limit: number) => string>> = {
  setting: () => "too far for the stay central setting",
  request: (limit) => `over the ${limit} minute walking limit the visitor asked for`,
  vague: () => "too far for the short walks the visitor asked for",
};

/** One issue as the model reads it, with the short refs it knows the places by. */
export function describeIssue(issue: ReviewIssue, plan: Plan, refFor: (placeId: string) => string): string {
  if (issue.kind === "closed") {
    const opens = issue.opensAt ? ` It opens again at ${issue.opensAt}.` : "";
    return `${issue.placeName} (${refFor(issue.placeId)}) is closed at ${issue.time} on this ${plan.dayName} plan.${opens} Move the stop to a time it is open, or use a place that is open then.`;
  }
  if (issue.kind === "budget") {
    const budget = issue.budgetChf && issue.inChf !== false ? `the CHF ${issue.budgetChf} per person budget` : "the budget setting";
    return `${issue.placeName} (${refFor(issue.placeId)}) is ${issue.price}, above ${budget} (${BUDGET_ALLOWS[issue.maxLevel]}). Use a cheaper place as the first pick of that section.`;
  }
  const ride = issue.source !== "setting" && issue.limit < TIGHT_WALK_MINUTES ? " If no place within the limit fits, a short tram or bus ride between the two is fine: say so in reply." : "";
  return `${issue.fromName} (${refFor(issue.fromId)}) to ${issue.toName} (${refFor(issue.toId)}) is about ${issue.minutes} minutes on foot, ${WALK_REASON[issue.source](issue.limit)}. Use stops that are closer together.${ride}`;
}

/** The issues of a plan as the lines the model reads. */
export function reviewPlan(plan: Plan, ctx: ReviewContext): string[] {
  return findIssues(plan, ctx).map((issue) => describeIssue(issue, plan, ctx.refFor));
}

const REVIEW_INTRO = "This plan was not shown yet, because the server found problems in it:";
const REVIEW_OUTRO =
  "Call present_plan again with the full corrected plan. You may search again if you need other places. If a problem cannot be fixed, keep the best plan you have and say plainly in reply what does not fit.";

/** The tool result the model gets instead of a silent pass. */
export function reviewMessage(problems: readonly string[]): string {
  return `${REVIEW_INTRO}\n${problems.map((p) => `- ${p}`).join("\n")}\n${REVIEW_OUTRO}`;
}
