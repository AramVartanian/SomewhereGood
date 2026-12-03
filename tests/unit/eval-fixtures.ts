import { evalCaseSchema, type EvalCase, type EvalCaseInput } from "@/lib/evals/case-schema";
import type { RunRecord } from "@/lib/evals/types";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import type { RouteLeg } from "@/lib/routes/types";

/** A Wednesday morning in Zurich. */
export const NOW_ISO = "2026-12-02T08:00:00.000Z";

export function evalCase(expect: Partial<EvalCaseInput["expect"]> = {}, overrides: Partial<EvalCaseInput> = {}): EvalCase {
  return evalCaseSchema.parse({ id: "case-one", request: "dinner then drinks", expect: { notes: "test case", ...expect }, ...overrides });
}

export function planPlace(id: string, extra: Partial<PlanPlace> = {}): PlanPlace {
  return {
    id,
    number: 1,
    name: `Place ${id}`,
    address: "Zürich",
    lat: 47.37,
    lng: 8.54,
    rating: 4.5,
    ratingCount: 100,
    price: "$$",
    category: "Restaurant",
    hoursOnPlannedDay: null,
    googleMapsUri: `https://maps.google.com/?q=${id}`,
    websiteUri: null,
    photo: null,
    why: "Fits the group",
    highlight: null,
    isMain: true,
    pinLabel: "1",
    plannedTime: null,
    openAtPlannedTime: true,
    openUntil: null,
    opensAt: null,
    ...extra,
  };
}

export function leg(from: string, to: string, minutes: number, extra: Partial<RouteLeg> = {}): RouteLeg {
  return { fromPlaceId: from, toPlaceId: to, mode: "walk", minutes, segments: [], estimated: false, ...extra };
}

/** A two stop evening: dinner at 19:00, drinks at 21:30, eight minutes apart on foot. */
export function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    searchId: "11111111-1111-4111-8111-111111111111",
    request: "dinner then drinks",
    location: "Zurich, Switzerland",
    title: "Dinner and drinks",
    needs: ["Dinner", "Drinks"],
    reply: "Dinner first, then a short walk to drinks.",
    followUps: [{ question: "What vibe?", options: ["Calm", "Lively"] }],
    dayName: "Saturday",
    timeline: [
      { time: "19:00", label: "Dinner", placeId: "a", placeName: "Place a", number: 1, minutesFromPrevious: null },
      { time: "21:30", label: "Drinks", placeId: "b", placeName: "Place b", number: 2, minutesFromPrevious: 8 },
    ],
    sections: [
      { heading: "Dinner", subtitle: "Calm start", places: [planPlace("a", { plannedTime: "19:00" }), planPlace("a2", { isMain: false, price: "$$$$" })] },
      { heading: "Drinks", subtitle: "Close by", places: [planPlace("b", { plannedTime: "21:30", number: 2, pinLabel: "2" })] },
    ],
    legs: [leg("a", "b", 8)],
    ...overrides,
  };
}

export function run(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    caseId: "case-one",
    trial: 1,
    nowIso: NOW_ISO,
    outcome: "plan",
    errorCode: null,
    errorDetail: null,
    plan: plan(),
    durationMs: 12_000,
    modelTurns: 3,
    toolCalls: 4,
    searches: 2,
    googleIds: ["a", "a2", "b"],
    proposedIds: ["P1", "P2", "P3"],
    rejectedIds: [],
    droppedIds: [],
    inputTokens: 9_000,
    outputTokens: 1_000,
    cacheReadTokens: 4_000,
    events: [{ type: "step", id: "understand", text: "Reading the vibe", status: "done" }],
    verification: null,
    ...overrides,
  };
}

export function failedRun(errorCode: RunRecord["errorCode"], overrides: Partial<RunRecord> = {}): RunRecord {
  return run({ outcome: "error", errorCode, errorDetail: "failed", plan: null, googleIds: [], proposedIds: [], ...overrides });
}
