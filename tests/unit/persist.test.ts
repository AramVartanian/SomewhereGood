import { describe, expect, it } from "vitest";
import { clearPlanState, KEEP_SETS, loadPlanState, MAX_STATE_CHARS, PLAN_STATE_KEY, savePlanState, trimSets, type SavedPlanState } from "@/lib/plan/persist";
import { INITIAL_STATE, planReducer } from "@/lib/plan/state";
import type { SimpleStorage } from "@/lib/plan/url";
import { EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import { samplePlan } from "./share-fixtures";

function memory(withRemove = true): SimpleStorage & { data: Map<string, string>; removeItem?: (key: string) => void } {
  const data = new Map<string, string>();
  const base = { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  return withRemove ? { ...base, removeItem: (k: string) => void data.delete(k) } : base;
}

function planWith(searchId: string, extra: Partial<Plan> = {}): Plan {
  return { ...samplePlan(), searchId, ...extra };
}

const SAVED_AT = Date.parse("2026-12-04T10:00:00Z");
const MINUTE = 60_000;

function withPlace(changes: Partial<PlanPlace>): Plan {
  const plan = planWith("a");
  const [first, ...rest] = plan.sections;
  return { ...plan, sections: [{ ...first, places: [{ ...first.places[0], ...changes }, ...first.places.slice(1)] }, ...rest] };
}

function saved(overrides: Partial<SavedPlanState> = {}): SavedPlanState {
  return {
    requestKey: "q=Sushi&loc=zurich",
    sets: [planWith("a"), planWith("b")],
    index: 1,
    chat: [{ role: "user", text: "Make it cheaper" }, { role: "assistant", text: "Done" }],
    context: { ...EMPTY_CONTEXT, size: 4, when: "saturday" },
    pinned: ["ChIJdinner"],
    savedAt: SAVED_AT,
    ...overrides,
  };
}

describe("plan state persistence", () => {
  it("saves and restores plans, chat, settings and pins for the same request", () => {
    const storage = memory();
    expect(savePlanState(storage, saved())).toBe(true);
    expect(loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT)).toEqual(saved());
  });

  it("restores a state up to 55 minutes old, while the server still has the search", () => {
    const storage = memory();
    savePlanState(storage, saved());
    expect(loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT + 55 * MINUTE)).toEqual(saved());
  });

  it("drops a state older than 55 minutes, so the page plans again from the request", () => {
    const storage = memory();
    savePlanState(storage, saved());
    expect(loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT + 55 * MINUTE + 1)).toBeNull();
    expect(storage.data.has(PLAN_STATE_KEY)).toBe(false);
  });

  it("drops a state saved before plans carried a time", () => {
    const storage = memory();
    const { savedAt: _dropped, ...old } = saved();
    storage.setItem(PLAN_STATE_KEY, JSON.stringify(old));
    expect(loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT)).toBeNull();
  });

  it("ignores a saved state for a different request", () => {
    const storage = memory();
    savePlanState(storage, saved());
    expect(loadPlanState(storage, "q=Pizza&loc=zurich", SAVED_AT)).toBeNull();
  });

  it.each([
    ["not json", "{oops"],
    ["no plans", JSON.stringify(saved({ sets: [] }))],
    ["index out of range", JSON.stringify(saved({ index: 5 }))],
    ["plan without sections", JSON.stringify(saved({ sets: [{ searchId: "a" } as unknown as Plan] }))],
    ["bad context", JSON.stringify({ ...saved(), context: { who: "aliens" } })],
    ["too many pins", JSON.stringify(saved({ pinned: ["1", "2", "3", "4", "5", "6", "7"] }))],
    ["a place with a script link", JSON.stringify(saved({ sets: [withPlace({ googleMapsUri: "javascript:alert(1)" })], index: 0 }))],
    ["a place with a script website", JSON.stringify(saved({ sets: [withPlace({ websiteUri: "javascript:alert(1)" })], index: 0 }))],
    ["a photo author with a data link", JSON.stringify(saved({ sets: [withPlace({ photo: { name: "p", authors: [{ name: "Ann", uri: "data:text/html,x" }] } })], index: 0 }))],
    ["a place without a name", JSON.stringify(saved({ sets: [withPlace({ name: undefined as unknown as string })], index: 0 }))],
    ["a section without places", JSON.stringify(saved({ sets: [planWith("a", { sections: [{ heading: "x" } as unknown as Plan["sections"][number]] })], index: 0 }))],
    ["over-large", "x".repeat(MAX_STATE_CHARS + 1)],
    ["empty", ""],
  ])("falls back to null for %s and clears it", (_label, raw) => {
    const storage = memory();
    storage.setItem(PLAN_STATE_KEY, raw);
    expect(loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT)).toBeNull();
    expect(storage.data.has(PLAN_STATE_KEY)).toBe(false);
  });

  it("copes without storage or with storage that throws", () => {
    const throwing: SimpleStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(savePlanState(null, saved())).toBe(false);
    expect(savePlanState(throwing, saved())).toBe(false);
    expect(loadPlanState(null, "x")).toBeNull();
    expect(loadPlanState(throwing, "x")).toBeNull();
    expect(() => clearPlanState(throwing)).not.toThrow();
  });

  it("keeps only the last versions when the state gets too large", () => {
    const big = "x".repeat(Math.ceil(MAX_STATE_CHARS / 8));
    const sets = Array.from({ length: 8 }, (_, i) => planWith(`s${i}`, { title: big }));
    const storage = memory();

    expect(savePlanState(storage, saved({ sets, index: 7 }))).toBe(true);
    const back = loadPlanState(storage, "q=Sushi&loc=zurich", SAVED_AT);

    expect(back?.sets.map((s) => s.searchId)).toEqual(["s3", "s4", "s5", "s6", "s7"]);
    expect(back?.index).toBe(4);
  });

  it("gives up and clears when even the last versions are too large", () => {
    const storage = memory();
    storage.setItem(PLAN_STATE_KEY, JSON.stringify(saved()));
    const huge = planWith("h", { title: "x".repeat(MAX_STATE_CHARS) });
    expect(savePlanState(storage, saved({ sets: [huge], index: 0 }))).toBe(false);
    expect(storage.data.has(PLAN_STATE_KEY)).toBe(false);
  });

  it("trims versions and moves the selected one along", () => {
    const sets = Array.from({ length: 7 }, (_, i) => planWith(`s${i}`));
    expect(trimSets(saved({ sets, index: 1 })).index).toBe(0);
    expect(trimSets(saved({ sets, index: 6 })).sets).toHaveLength(KEEP_SETS);
    const short = saved();
    expect(trimSets(short)).toBe(short);
  });

  it("clears with removeItem, or by blanking when storage has none", () => {
    const withRemove = memory();
    withRemove.setItem(PLAN_STATE_KEY, "x");
    clearPlanState(withRemove);
    expect(withRemove.data.has(PLAN_STATE_KEY)).toBe(false);

    const plain = memory(false);
    plain.setItem(PLAN_STATE_KEY, "x");
    clearPlanState(plain);
    expect(plain.data.get(PLAN_STATE_KEY)).toBe("");
    expect(loadPlanState(plain, "x")).toBeNull();
  });

  it("starting a new plan clears the saved one", () => {
    const storage = memory();
    savePlanState(storage, saved());
    startPlan("Pizza tonight", "Zurich", EMPTY_CONTEXT, storage);
    expect(storage.data.has(PLAN_STATE_KEY)).toBe(false);
  });
});

describe("restore action", () => {
  it("shows saved plans as results without a request", () => {
    const state = planReducer(INITIAL_STATE, { type: "restore", sets: saved().sets, index: 1, chat: saved().chat });
    expect(state).toMatchObject({ phase: "results", refining: false, index: 1, chat: saved().chat, error: null });
    expect(state.sets.map((s) => s.searchId)).toEqual(["a", "b"]);
    expect(state.needs).toEqual(["Quiet", "Birthday"]);
  });

  it("clamps the index and ignores an empty restore", () => {
    expect(planReducer(INITIAL_STATE, { type: "restore", sets: saved().sets, index: 9, chat: [] }).index).toBe(1);
    expect(planReducer(INITIAL_STATE, { type: "restore", sets: [], index: 0, chat: [] })).toBe(INITIAL_STATE);
  });
});
