import type Anthropic from "@anthropic-ai/sdk";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";
import { weatherForPlan } from "@/lib/weather/forecast";
import type { DayForecast } from "@/lib/weather/types";
import { resolvePlanRefs, type PlaceRefs } from "./refs";
import { describeIssue, findIssues, type ReviewIssue, type ReviewLimits } from "./review";
import { presentInput } from "./tools";
import { NoValidPlacesError, validatePlan } from "./validate";

type ToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;

export interface PresentContext {
  /** Every place Google returned for this request (plus the previous set on refine). */
  allowed: ReadonlyMap<string, PlaceRecord>;
  refs: PlaceRefs;
  pinnedIds: string[];
  jsDay: number;
  searchId: string;
  request: string;
  location: string;
  /** The city's time zone and whether it prices in CHF; missing means Zurich's. */
  timeZone?: string;
  inChf?: boolean;
  /** Hard limits from the visitor's settings. */
  limits: ReviewLimits;
  forecast: DayForecast[];
}

export type PresentOutcome =
  | {
      ok: true;
      plan: Plan;
      droppedIds: string[];
      /** Broken hard limits as the model reads them; empty when the plan is fine. */
      problems: string[];
      /** The same broken limits as data. */
      issues: ReviewIssue[];
    }
  | { ok: false; /** What to tell the model. */ error: string; droppedIds: string[] };

const NO_VALID_PLACES = "None of those placeIds came from search_places. Use only ids from the search results.";

/**
 * Reads one present_plan call: the validated plan with what the review found
 * in it, or the error to send back to the model.
 */
export function readPresent(block: ToolUseBlock, ctx: PresentContext): PresentOutcome {
  const parsed = presentInput.safeParse(block.input);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ");
    return { ok: false, error: `Invalid plan: ${detail}`, droppedIds: [] };
  }
  try {
    const { plan, droppedIds } = validatePlan(resolvePlanRefs(parsed.data, ctx.refs), {
      allowed: ctx.allowed,
      pinnedPlaceIds: ctx.pinnedIds,
      plannedJsDay: ctx.jsDay,
      searchId: ctx.searchId,
      request: ctx.request,
      location: ctx.location,
      timeZone: ctx.timeZone,
      inChf: ctx.inChf,
      maxPriceLevel: ctx.limits.maxPriceLevel,
    });
    const refFor = (id: string) => ctx.refs.refFor(id);
    const issues = findIssues(plan, { limits: ctx.limits, allowed: ctx.allowed, pinnedPlaceIds: ctx.pinnedIds, refFor });
    const problems = issues.map((issue) => describeIssue(issue, plan, refFor));
    const weather = weatherForPlan(ctx.forecast, plan.dayName, plan.timeline[0]?.time ?? null);
    return { ok: true, plan: { ...plan, weather }, droppedIds, problems, issues };
  } catch (error: unknown) {
    if (!(error instanceof NoValidPlacesError)) throw error;
    return { ok: false, error: NO_VALID_PLACES, droppedIds: error.droppedIds };
  }
}
