import { priceLevelNumber } from "@/lib/places/mapping";
import type { PlaceRecord } from "@/lib/places/types";
import type { Budget, Plan, PlanContext, PlanPlace } from "@/lib/plan/types";

/**
 * Hard limits the server can check by itself, taken from the settings the
 * visitor chose. Limits that only appear in the request text are left to the
 * model, which gets the distances and prices it needs to respect them.
 */
export interface ReviewLimits {
  /** Highest Google price level (0 free to 4 very expensive) a first pick may have; null for no limit. */
  maxPriceLevel: number | null;
  /** Longest estimated walk between two timeline stops, in minutes; null for no limit. */
  maxWalkMinutes: number | null;
}

/** Budget setting to the highest Google price level it allows. */
const BUDGET_MAX_LEVEL: Readonly<Record<Budget, number | null>> = { "0": 1, "30": 2, "80": 3, "999": null };
const BUDGET_ALLOWS: Readonly<Record<number, string>> = { 1: "Free or $", 2: "up to $$", 3: "up to $$$" };
/** The "stay central" setting says about 10 minutes; an estimate above this is clearly beyond it. */
const CENTRAL_MAX_WALK_MINUTES = 15;
const CENTRAL_DISTANCE = "10";

export function limitsFor(context: PlanContext): ReviewLimits {
  return {
    maxPriceLevel: context.budget ? BUDGET_MAX_LEVEL[context.budget] : null,
    maxWalkMinutes: context.distance === CENTRAL_DISTANCE ? CENTRAL_MAX_WALK_MINUTES : null,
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

function closedStops(plan: Plan, places: ReadonlyMap<string, PlanPlace>, ctx: ReviewContext): string[] {
  return plan.timeline.flatMap((stop) => {
    const place = places.get(stop.placeId);
    if (!place || place.openAtPlannedTime !== false) return [];
    const opens = place.opensAt ? ` It opens again at ${place.opensAt}.` : "";
    return [`${place.name} (${ctx.refFor(place.id)}) is closed at ${stop.time} on this ${plan.dayName} plan.${opens} Move the stop to a time it is open, or use a place that is open then.`];
  });
}

function overBudget(plan: Plan, ctx: ReviewContext): string[] {
  const max = ctx.limits.maxPriceLevel;
  if (max === null) return [];
  const mains = plan.sections.flatMap((s) => s.places.filter((p) => p.isMain && !ctx.pinnedPlaceIds.includes(p.id)));
  return mains.flatMap((place) => {
    const level = priceLevelNumber(ctx.allowed.get(place.id)?.priceLevel ?? null);
    if (level === null || level <= max) return [];
    return [`${place.name} (${ctx.refFor(place.id)}) is ${place.price}, above the budget setting (${BUDGET_ALLOWS[max]}). Use a cheaper place as the first pick of that section.`];
  });
}

function longWalks(plan: Plan, ctx: ReviewContext): string[] {
  const max = ctx.limits.maxWalkMinutes;
  if (max === null) return [];
  return plan.timeline.flatMap((stop, i) => {
    const minutes = stop.minutesFromPrevious;
    if (i === 0 || minutes === null || minutes <= max) return [];
    const prev = plan.timeline[i - 1];
    return [`${prev.placeName} (${ctx.refFor(prev.placeId)}) to ${stop.placeName} (${ctx.refFor(stop.placeId)}) is about ${minutes} minutes on foot, too far for the stay central setting. Use stops that are closer together.`];
  });
}

/**
 * What in a validated plan breaks a hard limit: a timeline stop that Google
 * says is closed at its planned time, a first pick above the budget setting,
 * or stops too far apart for the "stay central" setting. Empty when the plan
 * is fine. Unknown hours and prices are never reported.
 */
export function reviewPlan(plan: Plan, ctx: ReviewContext): string[] {
  const places = new Map(plan.sections.flatMap((s) => s.places).map((p) => [p.id, p]));
  return [...closedStops(plan, places, ctx), ...overBudget(plan, ctx), ...longWalks(plan, ctx)];
}

const REVIEW_INTRO = "This plan was not shown yet, because the server found problems in it:";
const REVIEW_OUTRO =
  "Call present_plan again with the full corrected plan. You may search again if you need other places. If a problem cannot be fixed, keep the best plan you have and say plainly in reply what does not fit.";

/** The tool result the model gets instead of a silent pass. */
export function reviewMessage(problems: readonly string[]): string {
  return `${REVIEW_INTRO}\n${problems.map((p) => `- ${p}`).join("\n")}\n${REVIEW_OUTRO}`;
}
