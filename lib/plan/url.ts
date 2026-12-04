import { toCityId } from "./cities";
import { clearPlanState } from "./persist";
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
  const params = new URLSearchParams({ q: request.trim(), loc: toCityId(location) });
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

/**
 * Hands a request to /plan without putting it in the address bar (no request
 * text in history, screenshots or server logs). Falls back to the URL when
 * storage is unavailable, e.g. some private modes.
 */
export function startPlan(request: string, location: string, context: PlanContext, storage: SimpleStorage | null, ownWords = false): string {
  const query = planQuery(request, location, context, ownWords);
  try {
    if (!storage) throw new Error("no storage");
    storage.setItem(STORAGE_KEY, query);
    clearPlanState(storage);
    return "/plan";
  } catch {
    return `/plan?${query}`;
  }
}

export interface PlanHandoff {
  body: PlanRequestBody | null;
  fromUrl: boolean;
  /** True only when the person typed the request; false for a sentence built from the taps. */
  ownWords: boolean;
}

/** Reads the request from an old-style URL first, otherwise from storage. */
export function readPlanRequest(params: URLSearchParams, storage: SimpleStorage | null): PlanHandoff {
  const fromUrl = fromSearchParams(params);
  if (fromUrl) {
    try {
      storage?.setItem(STORAGE_KEY, params.toString());
    } catch {
      // Keeping it only in memory is fine.
    }
    return { body: fromUrl, fromUrl: true, ownWords: params.get(OWN_WORDS_KEY) === "1" };
  }
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    const storedParams = new URLSearchParams(stored ?? "");
    return { body: stored ? fromSearchParams(storedParams) : null, fromUrl: false, ownWords: storedParams.get(OWN_WORDS_KEY) === "1" };
  } catch {
    return { body: null, fromUrl: false, ownWords: false };
  }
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
    location: toCityId(params.get("loc")),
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
