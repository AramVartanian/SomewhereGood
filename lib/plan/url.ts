import { BUDGET, DISTANCE, ENERGY, WHEN, WHO, type PlanContext, type PlanRequestBody } from "./types";

const DEFAULT_LOCATION = "Zurich";

function pick<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return allowed.find((a) => a === value) ?? null;
}

/** Landing and questionnaire hand a request to /plan through the URL. */
export function toPlanUrl(request: string, location: string, context: PlanContext): string {
  const params = new URLSearchParams({ q: request.trim(), loc: location.trim() || DEFAULT_LOCATION });
  const entries: [string, string | number | null][] = [
    ["who", context.who],
    ["size", context.size],
    ["budget", context.budget],
    ["when", context.when],
    ["distance", context.distance],
    ["energy", context.energy],
  ];
  for (const [key, value] of entries) if (value !== null) params.set(key, String(value));
  return `/plan?${params.toString()}`;
}

export function fromSearchParams(params: URLSearchParams): PlanRequestBody | null {
  const request = params.get("q")?.trim();
  if (!request || request.length < 3) return null;
  const size = Number(params.get("size"));
  return {
    request: request.slice(0, 500),
    location: (params.get("loc")?.trim() || DEFAULT_LOCATION).slice(0, 80),
    context: {
      who: pick(WHO, params.get("who")),
      size: Number.isInteger(size) && size >= 1 && size <= 20 ? size : null,
      budget: pick(BUDGET, params.get("budget")),
      when: pick(WHEN, params.get("when")),
      distance: pick(DISTANCE, params.get("distance")),
      energy: pick(ENERGY, params.get("energy")),
    },
  };
}

export const EMPTY_CONTEXT: PlanContext = { who: null, size: null, budget: null, when: null, distance: null, energy: null };
