import { DEFAULT_CITY, toLocation } from "./cities";
import { isPlanId, newPlanId, planIdFromPath, planPath } from "@/lib/plans/id";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO, type PlanContext, type PlanRequestBody } from "./types";

const MIN_CHF = 1;
const MAX_CHF = 2000;

function pick<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return allowed.find((a) => a === value) ?? null;
}

/** Set when the person typed the request themselves, as opposed to a sentence built from the taps. */
const OWN_WORDS_KEY = "own";

/** Serialised request (also the format kept in sessionStorage). */
export function planQuery(request: string, location: string, context: PlanContext, ownWords = false): string {
  const params = new URLSearchParams({ q: request.trim(), loc: toLocation(location) });
  if (ownWords) params.set(OWN_WORDS_KEY, "1");
  const entries: [string, string | number | null][] = [
    ["who", context.who],
    ["size", context.size],
    ["budget", context.budget],
    ["chf", context.budgetChf ?? null],
    ["when", context.when],
    ["distance", context.distance],
    ["energy", context.energy],
  ];
  for (const [key, value] of entries) if (value !== null) params.set(key, String(value));
  return params.toString();
}

/** Legacy and fallback form: the request in the URL. */
export function toPlanUrl(request: string, location: string, context: PlanContext): string {
  return `/plan?${planQuery(request, location, context)}`;
}

const STORAGE_KEY = "sg:plan-request";

/** Minimal storage surface, so the hand-off can be tested without a browser. */
export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const PLAN_ID_KEY = "pid";
/** Set until the plan has been asked for, so a reload does not plan a second time. */
const NEW_KEY = "new";

/**
 * Hands a request to a new plan page without putting it in the address bar (no
 * request text in history, screenshots or server logs). Falls back to the URL
 * when storage is unavailable, e.g. some private modes.
 */
export function startPlan(request: string, location: string, context: PlanContext, storage: SimpleStorage | null, ownWords = false): string {
  const query = planQuery(request, location, context, ownWords);
  const id = newPlanId();
  return writeHandoff(storage, query, id, true) ? planPath(id) : `/plan?${query}`;
}

function writeHandoff(storage: SimpleStorage | null, query: string, id: string, isNew: boolean): boolean {
  const params = new URLSearchParams(query);
  params.set(PLAN_ID_KEY, id);
  if (isNew) params.set(NEW_KEY, "1");
  else params.delete(NEW_KEY);
  try {
    if (!storage) return false;
    storage.setItem(STORAGE_KEY, params.toString());
    return true;
  } catch {
    return false;
  }
}

export interface PlanHandoff {
  planId: string;
  /** The request to plan; null when the plan is only opened. */
  body: PlanRequestBody | null;
  /** True when nobody asked the planner for it yet. */
  isNew: boolean;
  /** True only when the person typed the request; false for a sentence built from the taps. */
  ownWords: boolean;
}

function storedHandoff(storage: SimpleStorage | null): PlanHandoff | null {
  try {
    const params = new URLSearchParams(storage?.getItem(STORAGE_KEY) ?? "");
    const planId = params.get(PLAN_ID_KEY);
    return isPlanId(planId) ? { planId, body: fromSearchParams(params), isNew: params.has(NEW_KEY), ownWords: params.get(OWN_WORDS_KEY) === "1" } : null;
  } catch {
    return null;
  }
}

/**
 * What this page shows: the plan in its address, with the request when this tab
 * made it; a request in an old style link, as a new plan; or, at the bare
 * address, the plan this tab made last. Null when there is nothing to show.
 */
export function readPlanRequest(pathname: string, params: URLSearchParams, storage: SimpleStorage | null): PlanHandoff | null {
  const stored = storedHandoff(storage);
  const planId = planIdFromPath(pathname);
  if (planId) return stored?.planId === planId ? stored : { planId, body: null, isNew: false, ownWords: false };
  const body = fromSearchParams(params);
  if (body) return { planId: newPlanId(), body, isNew: true, ownWords: params.get(OWN_WORDS_KEY) === "1" };
  return stored;
}

/** The planner has been asked: from now on this address only opens the plan. The request stays for "Try again". */
export function markStarted(storage: SimpleStorage | null, handoff: PlanHandoff): void {
  if (!handoff.body) return;
  writeHandoff(storage, planQuery(handoff.body.request, handoff.body.location, handoff.body.context, handoff.ownWords), handoff.planId, false);
}

export function browserStorage(): SimpleStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function fromSearchParams(params: URLSearchParams): PlanRequestBody | null {
  const request = params.get("q")?.trim();
  if (!request || request.length < 3) return null;
  const size = Number(params.get("size"));
  const budgetChf = Number(params.get("chf"));
  return {
    request: request.slice(0, 500),
    location: toLocation(params.get("loc")),
    context: {
      who: pick(WHO, params.get("who")),
      size: Number.isInteger(size) && size >= 1 && size <= 20 ? size : null,
      budget: pick(BUDGET, params.get("budget")),
      // Only present when typed, so contexts without it stay equal to EMPTY_CONTEXT.
      ...(params.has("chf") && Number.isInteger(budgetChf) && budgetChf >= MIN_CHF && budgetChf <= MAX_CHF ? { budgetChf } : {}),
      when: pick(WHEN, params.get("when")),
      distance: pick(DISTANCE, params.get("distance")),
      energy: pick(ENERGY, params.get("energy")),
    },
  };
}

export const EMPTY_CONTEXT: PlanContext = { who: null, size: null, budget: null, when: null, distance: null, energy: null };

const CITY_KEY = "sg:city";

/** The city chosen on the start page, kept for the tab so the guided questions plan for it too. */
const DRAFT_KEY = "sg:draft";
const MAX_DRAFT = 500;

/** Words and a city to start the next plan with, e.g. from a saved place. Read once. */
export interface PlanDraft {
  location: string;
  text: string;
}

export function saveDraft(storage: SimpleStorage | null, draft: PlanDraft): void {
  try {
    storage?.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The start page then opens empty.
  }
}

export function takeDraft(storage: SimpleStorage | null): PlanDraft | null {
  try {
    const raw = storage?.getItem(DRAFT_KEY);
    if (!raw) return null;
    storage?.setItem(DRAFT_KEY, "");
    const { location, text } = JSON.parse(raw) as Record<string, unknown>;
    return typeof location === "string" && typeof text === "string" ? { location: toLocation(location), text: text.slice(0, MAX_DRAFT) } : null;
  } catch {
    return null;
  }
}

export function saveCity(storage: SimpleStorage | null, location: string): void {
  try {
    storage?.setItem(CITY_KEY, toLocation(location));
  } catch {
    // Storage can be unavailable in private modes; the plan then falls back to the default city.
  }
}

export function loadCity(storage: SimpleStorage | null): string {
  try {
    return storage ? toLocation(storage.getItem(CITY_KEY)) : DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}
