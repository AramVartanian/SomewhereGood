import Anthropic from "@anthropic-ai/sdk";
import type { SearchParams } from "@/lib/places/client";
import { toSummary } from "@/lib/places/mapping";
import { PlacesError, type LatLng, type PlaceRecord, type PlaceSummary, type ResolvedLocation } from "@/lib/places/types";
import { isKnownCity, locationQuery } from "@/lib/plan/cities";
import { localDay, plannedJsDay, weekdayName, type ValidPlanRequest } from "@/lib/plan/request";
import type { Plan, PlanErrorCode, PlanEvent } from "@/lib/plan/types";
import { isAbortError, ModelApiError } from "@/lib/ai/errors";
import { carriedPlaces } from "./carry";
import { walkHints } from "./distances";
import { cleanText, leaksInternals } from "./guard";
import { buildUserMessage, NUDGE_MESSAGE } from "./prompt";
import {
  MAX_SEARCHES,
  noteNeedsInput,
  playfulLine,
  searchInput,
  searchStepText,
  toGooglePriceLevels,
  TOOL_DECLINE,
  TOOL_NOTE_NEEDS,
  TOOL_PRESENT,
  TOOL_SEARCH,
} from "./tools";
import { readPresent, type PresentContext } from "./present";
import { PlaceRefs } from "./refs";
import { honestRefinement } from "./refine-reply";
import { limitsFor, reviewMessage, type ReviewIssue } from "./review";
import { storedWalkLimit, walkLimitFromText, walkLimitInForce, type TextWalkLimit } from "./walk-limit";
import { forecastForPrompt } from "@/lib/weather/forecast";
import type { DayForecast } from "@/lib/weather/types";

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;
type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;
type TextBlock = Anthropic.Beta.Messages.BetaTextBlockParam;
type Message = Anthropic.Beta.Messages.BetaMessage;

const MAX_TURNS = 6;
const NEAR_RADIUS_M = 1_500;

export interface TurnHooks {
  onToolUseStart: (name: string) => void;
  onToolUseComplete: (block: ToolUseBlock) => void;
}

/** One model call. Wraps the SDK so the loop can be tested without the API. */
export type ModelTurn = (messages: MessageParam[], hooks: TurnHooks, signal: AbortSignal) => Promise<Message>;

export interface StoredSearch {
  request: string;
  location: string;
  plan: Plan;
  places: PlaceRecord[];
  /** Walking limit stated in words that was in force for this search; missing on older records. */
  walkLimit?: TextWalkLimit | null;
}

export interface PlannerDeps {
  modelTurn: ModelTurn;
  search: (params: SearchParams) => Promise<PlaceRecord[]>;
  /** cityOnly: accept the result only when Google calls it a city or region (used for typed cities). */
  resolve: (text: string, options?: { cityOnly?: boolean }) => Promise<ResolvedLocation>;
  loadPrevious: (searchId: string) => Promise<StoredSearch | null>;
  /** Daily forecast for the coming week; an empty list when unavailable. */
  forecast: (center: LatLng) => Promise<DayForecast[]>;
  now: () => Date;
  newId: () => string;
}

export interface PlanResult {
  plan: Plan;
  /** Every place this request may show, kept for refinement. */
  places: PlaceRecord[];
  toolCalls: number;
  droppedIds: string[];
  /** Limits the shown plan still breaks after the corrective turn; empty when it keeps them all. */
  unmet: ReviewIssue[];
  /** Walking limit stated in words in force for this request, stored for the next refinement. */
  walkLimit: TextWalkLimit | null;
}

export class PlanFailure extends Error {
  constructor(
    readonly code: PlanErrorCode,
    detail: string,
  ) {
    super(detail);
    this.name = "PlanFailure";
  }
}

type Emit = (event: PlanEvent) => void;

interface LoopState {
  allowed: Map<string, PlaceRecord>;
  searches: number;
  searchFailures: number;
  toolCalls: number;
  understood: boolean;
  announced: Set<string>;
  refs: PlaceRefs;
  /** How many allowed places the model already has walking distances for. */
  hinted: number;
}

/** Adds a place to the allowed set and returns what the model sees, keyed by short ref. */
function admit(state: LoopState, place: PlaceRecord, center: LatLng, jsDay: number): PlaceSummary {
  state.allowed.set(place.id, place);
  return { ...toSummary(place, center, jsDay), id: state.refs.refFor(place.id) };
}

function toolResult(id: string, content: string, isError = false): ToolResult {
  return { type: "tool_result", tool_use_id: id, content, ...(isError ? { is_error: true } : {}) };
}

function markUnderstood(state: LoopState, emit: Emit): void {
  if (state.understood) return;
  state.understood = true;
  emit({ type: "step", id: "understand", text: STEP.understand, status: "done" });
}

/** Shows the needs chips and the model's vibe line as soon as note_needs is complete. */
function announceNeeds(block: ToolUseBlock, state: LoopState, emit: Emit): void {
  if (block.name !== TOOL_NOTE_NEEDS || state.announced.has(block.id)) return;
  const parsed = noteNeedsInput.safeParse(block.input);
  if (!parsed.success) return;
  state.announced.add(block.id);
  const needs = parsed.data.needs.map(cleanText).filter((n) => n && !leaksInternals(n));
  if (needs.length) emit({ type: "needs", needs });
  markUnderstood(state, emit);
  const vibe = playfulLine(parsed.data.vibe);
  if (vibe) emit({ type: "step", id: "understand", text: vibe, status: "done" });
}

/** Announces a search as soon as its input is complete, before the turn ends. */
function announceSearch(block: ToolUseBlock, state: LoopState, emit: Emit): void {
  if (block.name !== TOOL_SEARCH || state.announced.has(block.id)) return;
  const parsed = searchInput.safeParse(block.input);
  if (!parsed.success) return;
  state.announced.add(block.id);
  markUnderstood(state, emit);
  emit({ type: "step", id: `search-${block.id}`, text: searchStepText(parsed.data), status: "active" });
}

async function runSearch(
  block: ToolUseBlock,
  state: LoopState,
  ctx: { location: ResolvedLocation; jsDay: number; deps: PlannerDeps; emit: Emit },
): Promise<ToolResult> {
  const parsed = searchInput.safeParse(block.input);
  if (!parsed.success) return toolResult(block.id, `Invalid input: ${parsed.error.issues[0]?.message}`, true);
  if (state.searches >= MAX_SEARCHES) return toolResult(block.id, "Search limit reached. Present your plan with the places you have.", true);
  state.searches += 1;
  announceSearch(block, state, ctx.emit);
  const text = searchStepText(parsed.data);

  try {
    let center: LatLng = ctx.location.center;
    let radiusM = ctx.location.radiusM;
    if (parsed.data.near) {
      const near = await ctx.deps.resolve(`${parsed.data.near}, ${ctx.location.label}`);
      center = near.center;
      radiusM = NEAR_RADIUS_M;
    }
    const places = await ctx.deps.search({
      query: parsed.data.query,
      center,
      radiusM,
      priceLevels: toGooglePriceLevels(parsed.data.priceLevels),
      openNow: parsed.data.openNow,
      maxResults: parsed.data.maxResults,
    });
    const summaries = places.map((p) => admit(state, p, center, ctx.jsDay));
    ctx.emit({ type: "step", id: `search-${block.id}`, text, status: "done" });
    if (places.length === 0) return toolResult(block.id, "No places found. Try a broader query or drop the filters.");
    return toolResult(block.id, JSON.stringify(summaries));
  } catch (error: unknown) {
    state.searchFailures += 1;
    ctx.emit({ type: "step", id: `search-${block.id}`, text, status: "done" });
    const detail = error instanceof PlacesError && error.status === 404 ? `Could not find "${parsed.data.near}".` : "Search failed.";
    return toolResult(block.id, `${detail} Try a different query.`, true);
  }
}

function mapError(error: unknown): PlanFailure {
  if (error instanceof PlanFailure) return error;
  if (error instanceof PlacesError) return new PlanFailure(error.status === 404 ? "location_not_found" : "places_unavailable", error.message);
  if (error instanceof Anthropic.APIUserAbortError) return new PlanFailure("timeout", "Request aborted");
  if (error instanceof Anthropic.APIError) return new PlanFailure("ai_unavailable", `Claude API error ${error.status ?? ""}`.trim());
  if (error instanceof ModelApiError) return new PlanFailure("ai_unavailable", error.message);
  if (isAbortError(error)) return new PlanFailure("timeout", "Request aborted");
  if (error instanceof Error && error.name === "TimeoutError") return new PlanFailure("timeout", error.message);
  return new PlanFailure("internal", error instanceof Error ? error.message : "Unknown error");
}

/**
 * Walking minutes between the places this turn's searches added and every
 * place found before, as one text block after the tool results.
 */
function distanceHints(state: LoopState): TextBlock[] {
  const places = [...state.allowed.values()].map((p) => ({ ref: state.refs.refFor(p.id), location: p.location }));
  const text = walkHints(places.slice(0, state.hinted), places.slice(state.hinted));
  state.hinted = places.length;
  return text ? [{ type: "text", text }] : [];
}

/** Fixed step lines. Each one still stands for real work in this file. */
export const STEP = {
  understand: "Reading the vibe",
  weather: "Checking if you need an umbrella",
  noWeather: "No forecast right now, planning without it",
  build: "Putting the finishing touches on your plan",
  fix: "Double-checking a stop that did not fit",
  compare: (count: number) => `Weighing up ${count} spots on rating, price and distance`,
} as const;

/** One real forecast lookup, shown as its own step. Never fails the plan. */
async function checkWeather(center: LatLng, deps: PlannerDeps, emit: Emit): Promise<DayForecast[]> {
  emit({ type: "step", id: "weather", text: STEP.weather, status: "active" });
  const days = await deps.forecast(center).catch(() => []);
  emit({ type: "step", id: "weather", text: days.length > 0 ? STEP.weather : STEP.noWeather, status: "done" });
  return days;
}

/**
 * Runs the planner: resolve location, let the model search Google Places and
 * present a plan, then validate it so only real places reach the user.
 */
export async function runPlan(req: ValidPlanRequest, emit: Emit, deps: PlannerDeps, signal: AbortSignal): Promise<PlanResult> {
  try {
    return await runPlanInner(req, emit, deps, signal);
  } catch (error: unknown) {
    throw mapError(error);
  }
}

async function runPlanInner(req: ValidPlanRequest, emit: Emit, deps: PlannerDeps, signal: AbortSignal): Promise<PlanResult> {
  emit({ type: "step", id: "understand", text: STEP.understand, status: "active" });

  const [location, previous] = await Promise.all([
    deps.resolve(locationQuery(req.location), { cityOnly: !isKnownCity(req.location) }),
    req.previousSearchId ? deps.loadPrevious(req.previousSearchId) : Promise.resolve(null),
  ]);

  const forecast = await checkWeather(location.center, deps, emit);
  const now = deps.now();
  const jsDay = plannedJsDay(req.context.when, now, location.timeZone);
  const state: LoopState = { allowed: new Map(), searches: 0, searchFailures: 0, toolCalls: 0, understood: false, announced: new Set(), refs: new PlaceRefs(), hinted: 0 };
  const carried = previous ? carriedPlaces(previous.plan, previous.places, req.pinnedPlaceIds) : [];
  const previousPlaces = carried.map((p) => admit(state, p, location.center, jsDay));
  const ref = (id: string) => state.refs.refFor(id);

  const pinnedIds = (req.pinnedPlaceIds ?? []).filter((id) => state.allowed.has(id));
  const messages: MessageParam[] = [
    {
      role: "user",
      content: buildUserMessage({
        request: req.request,
        locationLabel: location.label,
        inChf: location.inChf,
        todayLabel: localDay(now, location.timeZone).label,
        plannedDayName: weekdayName(jsDay),
        forecast: forecastForPrompt(forecast),
        context: req.context,
        previous: previous
          ? { request: previous.request, title: previous.plan.title, sections: previous.plan.sections.map((s) => ({ heading: s.heading, placeIds: s.places.map((p) => ref(p.id)) })) }
          : null,
        previousPlaces,
        pinned: pinnedIds.map((id) => ({ id: ref(id), name: state.allowed.get(id)?.name ?? id })),
      }),
    },
  ];

  // Limits in force: the settings, plus a walking limit from this message or, unless withdrawn, from the earlier request.
  const walkLimit = walkLimitInForce(previous ? storedWalkLimit(previous) : null, walkLimitFromText(req.request));
  const limits = limitsFor(req.context, walkLimit);
  const presentCtx: PresentContext = { allowed: state.allowed, refs: state.refs, pinnedIds, jsDay, searchId: deps.newId(), request: req.request, location: location.label, timeZone: location.timeZone, inChf: location.inChf, limits, forecast };
  let nudged = false;
  let lastDropped: string[] = [];
  /** A valid plan the review sent back once; shown if the model does not come up with a better one. */
  let reviewed: PlanResult | null = null;
  const finish = (result: PlanResult): PlanResult => {
    if (reviewed) emit({ type: "step", id: "fix", text: STEP.fix, status: "done" });
    emit({ type: "step", id: "build", text: STEP.build, status: "done" });
    // A refinement that changed nothing must not claim it did.
    return previous ? { ...result, plan: honestRefinement(previous.plan, result.plan, req.request) } : result;
  };
  const hooks: TurnHooks = {
    onToolUseStart: (name) => {
      if (name !== TOOL_PRESENT) return;
      markUnderstood(state, emit);
      emit({ type: "step", id: "compare", text: STEP.compare(state.allowed.size), status: "done" });
      emit({ type: "step", id: "build", text: STEP.build, status: "active" });
    },
    onToolUseComplete: (block) => {
      announceNeeds(block, state, emit);
      announceSearch(block, state, emit);
    },
  };

  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    // Once a valid plan exists, a failed or cut-off corrective turn falls back to it.
    const message = await deps.modelTurn(messages, hooks, signal).catch((error: unknown) => (reviewed ? null : Promise.reject(error)));
    if (!message || (reviewed && message.stop_reason !== "tool_use")) return finish(reviewed as PlanResult);
    if (message.stop_reason === "refusal") throw new PlanFailure("off_topic", "Model refused the request");
    if (message.stop_reason === "max_tokens") throw new PlanFailure("no_plan", "Model output was cut off");

    const toolUses = message.content.filter((b): b is ToolUseBlock => b.type === "tool_use");
    messages.push({ role: "assistant", content: message.content });

    if (toolUses.length === 0) {
      if (nudged) break;
      nudged = true;
      messages.push({ role: "user", content: NUDGE_MESSAGE });
      continue;
    }
    state.toolCalls += toolUses.length;
    const decline = toolUses.find((b) => b.name === TOOL_DECLINE);
    if (decline) {
      const reason = (decline.input as { reason?: unknown } | null)?.reason;
      throw new PlanFailure("off_topic", `Declined: ${typeof reason === "string" ? reason.slice(0, 20) : "unknown"}`);
    }

    const results: ToolResult[] = [];
    let finished: PlanResult | null = null;
    const searchCtx = { location, jsDay, deps, emit };

    const settled = await Promise.all(
      toolUses.map(async (block): Promise<ToolResult> => {
        if (block.name === TOOL_NOTE_NEEDS) {
          announceNeeds(block, state, emit);
          markUnderstood(state, emit);
          return toolResult(block.id, "Noted.");
        }
        if (block.name === TOOL_SEARCH) return runSearch(block, state, searchCtx);
        return toolResult(block.id, "Unknown tool.", true);
      }),
    );
    results.push(...settled.filter((_, i) => toolUses[i].name !== TOOL_PRESENT));

    const present = toolUses.find((b) => b.name === TOOL_PRESENT);
    if (present) {
      const outcome = readPresent(present, presentCtx);
      if (!outcome.ok) {
        if (outcome.droppedIds.length > 0) lastDropped = outcome.droppedIds;
        results.push(toolResult(present.id, outcome.error, true));
      } else {
        const result = { plan: outcome.plan, places: [...state.allowed.values()], toolCalls: state.toolCalls, droppedIds: outcome.droppedIds, unmet: outcome.issues, walkLimit };
        if (outcome.problems.length === 0 || reviewed) {
          finished = result;
        } else {
          // One corrective turn, only for a broken hard limit; the second plan is shown as it comes.
          reviewed = result;
          emit({ type: "step", id: "fix", text: STEP.fix, status: "active" });
          results.push(toolResult(present.id, reviewMessage(outcome.problems), true));
        }
      }
    }

    if (finished) return finish(finished);

    const searched = toolUses.some((b) => b.name === TOOL_SEARCH);
    if (searched && state.allowed.size > 0) {
      emit({ type: "step", id: "compare", text: STEP.compare(state.allowed.size), status: "active" });
    }
    messages.push({ role: "user", content: [...results, ...(searched ? distanceHints(state) : [])] });
  }

  if (reviewed) return finish(reviewed);
  if (state.allowed.size === 0 && state.searchFailures > 0) throw new PlanFailure("places_unavailable", "Every search failed");
  if (lastDropped.length > 0) throw new PlanFailure("no_valid_places", `Dropped ${lastDropped.length} invented place ids`);
  throw new PlanFailure("no_plan", "Model did not present a plan");
}
