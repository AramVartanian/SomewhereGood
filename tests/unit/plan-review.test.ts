import { describe, expect, it } from "vitest";
import { walkHints, WALK_HINT_MAX_MINUTES } from "@/lib/agent/distances";
import { describeIssue, findIssues, limitsFor, reviewMessage, reviewPlan, type ReviewContext } from "@/lib/agent/review";
import { dayOffsets, validatePlan, type RawPlanInput } from "@/lib/agent/validate";
import { priceLevelNumber } from "@/lib/places/mapping";
import type { PlaceRecord } from "@/lib/places/types";
import type { PlanContext } from "@/lib/plan/types";
import { place } from "./fixtures";

const NO_CONTEXT: PlanContext = { who: null, size: null, budget: null, when: null, distance: null, energy: null };

const dinner = place("dinner", 47.3726, 8.5389, { name: "Dinner Place", priceLevel: "PRICE_LEVEL_INEXPENSIVE" });
const near = place("near", 47.3745, 8.5402, { name: "Near Bar" });
const far = place("far", 47.37, 8.552, { name: "Far Bar", priceLevel: "PRICE_LEVEL_EXPENSIVE" });
const acrossTown = place("across", 47.41, 8.6, { name: "Across Town" });
const lateBar = place("late", 47.3746, 8.5403, {
  name: "Late Bar",
  periods: [
    { open: { day: 4, hour: 18, minute: 0 }, close: { day: 5, hour: 0, minute: 0 } },
    { open: { day: 5, hour: 18, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } },
  ],
});
const allowed: ReadonlyMap<string, PlaceRecord> = new Map([dinner, near, far, acrossTown, lateBar].map((p) => [p.id, p]));

const FRIDAY = 5;

function input(overrides: Partial<RawPlanInput> = {}): RawPlanInput {
  return {
    title: "Dinner and a drink",
    needs: ["Dinner", "Drinks"],
    timeline: [
      { time: "19:30", placeId: "dinner", label: "Dinner" },
      { time: "22:00", placeId: "near", label: "Drinks" },
    ],
    sections: [
      { heading: "Dinner", subtitle: "", places: [{ placeId: "dinner", why: "Good food", highlight: null }] },
      { heading: "Drinks", subtitle: "", places: [{ placeId: "near", why: "Close by", highlight: null }, { placeId: "far", why: "Worth the walk", highlight: null }] },
    ],
    ...overrides,
  };
}

function validated(raw: RawPlanInput, maxPriceLevel: number | null = null) {
  return validatePlan(raw, { allowed, pinnedPlaceIds: [], plannedJsDay: FRIDAY, searchId: "s1", request: "dinner then drinks", location: "Zurich", maxPriceLevel }).plan;
}

function reviewCtx(context: Partial<PlanContext>, pinnedPlaceIds: string[] = []): ReviewContext {
  return { limits: limitsFor({ ...NO_CONTEXT, ...context }), allowed, pinnedPlaceIds, refFor: (id) => `ref-${id}` };
}

describe("walkHints", () => {
  const ref = (p: PlaceRecord, n: number) => ({ ref: `P${n}`, location: p.location });

  it("lists each pair once, on the line of the place found later, and leaves out long walks", () => {
    const text = walkHints([ref(dinner, 1)], [ref(near, 2), ref(far, 3), ref(acrossTown, 4)]) ?? "";

    const lines = text.split("\n");
    expect(lines[0]).toContain(`more than ${WALK_HINT_MAX_MINUTES} minutes apart on foot`);
    expect(lines.slice(1)).toEqual(["P2: P1 4", "P3: P1 17, P2 17"]);
  });

  it("says so when nothing is within walking distance, and is null with nothing new or a single place", () => {
    expect(walkHints([ref(dinner, 1)], [ref(acrossTown, 2)])).toContain("No two of these places are within walking distance");
    expect(walkHints([ref(dinner, 1), ref(near, 2)], [])).toBeNull();
    expect(walkHints([], [ref(dinner, 1)])).toBeNull();
  });
});

describe("dayOffsets", () => {
  it("moves stops after midnight to the next day and ignores unreadable times", () => {
    expect(dayOffsets(["19:30", "22:00", "23:45"])).toEqual([0, 0, 0]);
    expect(dayOffsets(["22:30", "00:30", "02:00"])).toEqual([0, 1, 1]);
    expect(dayOffsets(["23:45", "late", "0:15"])).toEqual([0, 0, 1]);
    expect(dayOffsets([])).toEqual([]);
  });
});

describe("validatePlan opening hours past midnight", () => {
  const night = (barTime: string, dinnerTime: string) =>
    validated(input({ timeline: [{ time: dinnerTime, placeId: "dinner", label: "Dinner" }, { time: barTime, placeId: "late", label: "Drinks" }], sections: [input().sections[0], { heading: "Drinks", subtitle: "", places: [{ placeId: "late", why: "Open late", highlight: null }] }] }));

  it("checks 00:30 after a 23:45 stop against the night of the planned day", () => {
    const bar = night("00:30", "23:45").sections[1].places[0];

    expect(bar).toMatchObject({ plannedTime: "00:30", openAtPlannedTime: true, openUntil: "02:00", hoursOnPlannedDay: "6:00 PM – 1:00 AM" });
  });

  it("still reports a stop that is closed after midnight", () => {
    const bar = night("02:30", "23:45").sections[1].places[0];

    expect(bar).toMatchObject({ openAtPlannedTime: false, opensAt: "18:00" });
  });
});

describe("validatePlan budget", () => {
  it("leaves out an alternative above the budget setting and keeps first picks, timeline stops and pinned places", () => {
    const farFirst = input({ timeline: [], sections: [input().sections[0], { heading: "Drinks", subtitle: "", places: [{ placeId: "far", why: "Worth it", highlight: null }, { placeId: "near", why: "Close", highlight: null }] }] });
    const ids = (raw: RawPlanInput, max: number | null, pinned: string[] = []) =>
      validatePlan(raw, { allowed, pinnedPlaceIds: pinned, plannedJsDay: FRIDAY, searchId: "s1", request: "r", location: "Zurich", maxPriceLevel: max }).plan.sections[1].places.map((p) => p.id);

    expect(ids(input(), 2)).toEqual(["near"]);
    expect(ids(input(), 3)).toEqual(["near", "far"]);
    expect(ids(input(), null)).toEqual(["near", "far"]);
    expect(ids(farFirst, 2)).toEqual(["far", "near"]);
    expect(ids(input(), 2, ["far"])).toEqual(["near", "far"]);
    expect(ids(input({ timeline: [{ time: "19:30", placeId: "dinner", label: "Dinner" }, { time: "22:00", placeId: "far", label: "Drinks" }] }), 2)).toEqual(["far", "near"]);
  });
});

describe("limitsFor", () => {
  it("turns the budget and distance settings into hard limits", () => {
    // The limits also carry the effective budget in CHF, so the reply can name it.
    expect(limitsFor(NO_CONTEXT)).toEqual({ maxPriceLevel: null, budgetChf: null, maxWalkMinutes: null, walkSource: null });
    expect(limitsFor({ ...NO_CONTEXT, budget: "0", distance: "10" })).toEqual({ maxPriceLevel: 1, budgetChf: 0, maxWalkMinutes: 15, walkSource: "setting" });
    expect(limitsFor({ ...NO_CONTEXT, budget: "30", distance: "30" })).toEqual({ maxPriceLevel: 2, budgetChf: 30, maxWalkMinutes: null, walkSource: null });
    expect(limitsFor({ ...NO_CONTEXT, budget: "80" }).maxPriceLevel).toBe(3);
    expect(limitsFor({ ...NO_CONTEXT, budget: "999" }).maxPriceLevel).toBeNull();
  });

  it("takes the price level from the typed amount first, like the cost line", () => {
    expect(limitsFor({ ...NO_CONTEXT, budget: "80", budgetChf: 30 })).toMatchObject({ maxPriceLevel: 2, budgetChf: 30 });
    expect(limitsFor({ ...NO_CONTEXT, budgetChf: 30 }).maxPriceLevel).toBe(2);
    expect(limitsFor({ ...NO_CONTEXT, budgetChf: 25 }).maxPriceLevel).toBe(1);
    expect(limitsFor({ ...NO_CONTEXT, budgetChf: 50 }).maxPriceLevel).toBe(2);
    expect(limitsFor({ ...NO_CONTEXT, budgetChf: 90 }).maxPriceLevel).toBe(3);
    expect(limitsFor({ ...NO_CONTEXT, budget: "30", budgetChf: 120 })).toMatchObject({ maxPriceLevel: null, budgetChf: 120 });
  });
});

describe("limitsFor with a walking limit from the request text", () => {
  it("takes the strictest of the setting and the stated limit", () => {
    expect(limitsFor({ ...NO_CONTEXT, distance: "10" }, { kind: "minutes", minutes: 5 })).toMatchObject({ maxWalkMinutes: 5, walkSource: "request" });
    expect(limitsFor({ ...NO_CONTEXT, distance: "10" }, { kind: "minutes", minutes: 25 })).toMatchObject({ maxWalkMinutes: 15, walkSource: "setting" });
  });

  it("prefers the visitor's own words on a tie and reads a vague wish as short walks", () => {
    expect(limitsFor({ ...NO_CONTEXT, distance: "10" }, { kind: "vague" })).toMatchObject({ maxWalkMinutes: 15, walkSource: "vague" });
    expect(limitsFor(NO_CONTEXT, { kind: "minutes", minutes: 8 })).toMatchObject({ maxWalkMinutes: 8, walkSource: "request" });
  });
});

describe("findIssues and describeIssue", () => {
  const farMain = input({ timeline: [{ time: "19:30", placeId: "dinner", label: "Dinner" }, { time: "22:00", placeId: "far", label: "Drinks" }] });

  it("returns a broken walking limit as data, with the plan's own names", () => {
    const ctx = { ...reviewCtx({}), limits: limitsFor(NO_CONTEXT, { kind: "minutes", minutes: 5 }) };

    const issues = findIssues(validated(farMain), ctx);

    expect(issues).toEqual([{ kind: "walk", fromId: "dinner", fromName: "Dinner Place", toId: "far", toName: "Far Bar", minutes: 17, limit: 5, source: "request" }]);
  });

  it("tells the model about a stated limit and, under 10 minutes, that a short ride is allowed", () => {
    const plan = validated(farMain);
    const tight = describeIssue({ kind: "walk", fromId: "dinner", fromName: "Dinner Place", toId: "far", toName: "Far Bar", minutes: 17, limit: 5, source: "request" }, plan, (id) => id);
    const vague = describeIssue({ kind: "walk", fromId: "dinner", fromName: "Dinner Place", toId: "far", toName: "Far Bar", minutes: 17, limit: 15, source: "vague" }, plan, (id) => id);

    expect(tight).toContain("over the 5 minute walking limit the visitor asked for");
    expect(tight).toContain("a short tram or bus ride between the two is fine");
    expect(vague).toContain("too far for the short walks the visitor asked for");
    expect(vague).not.toContain("tram");
  });
});

describe("reviewPlan", () => {
  const farMain = input({ timeline: [{ time: "19:30", placeId: "dinner", label: "Dinner" }, { time: "22:00", placeId: "far", label: "Drinks" }] });

  it("finds nothing in a plan that keeps to the limits, or when no limit is set", () => {
    expect(reviewPlan(validated(input()), reviewCtx({ budget: "30", distance: "10" }))).toEqual([]);
    expect(reviewPlan(validated(farMain), reviewCtx({}))).toEqual([]);
  });

  it("reports a first pick over budget and a walk beyond the stay central setting, by short ref", () => {
    const problems = reviewPlan(validated(farMain), reviewCtx({ budget: "30", distance: "10" }));

    expect(problems).toHaveLength(2);
    // Names the amount the level comes from.
    expect(problems[0]).toContain("Far Bar (ref-far) is $$$, above the CHF 30 per person budget (up to $$).");
    expect(problems[1]).toContain("Dinner Place (ref-dinner) to Far Bar (ref-far) is about 17 minutes on foot");
  });

  it("enforces a typed CHF 30 even when the bucket says 80 or is empty", () => {
    expect(reviewPlan(validated(farMain), reviewCtx({ budget: "80", budgetChf: 30 }))).toHaveLength(1);
    expect(reviewPlan(validated(farMain), reviewCtx({ budgetChf: 30 }))[0]).toContain("above the CHF 30 per person budget");
    expect(reviewPlan(validated(farMain), reviewCtx({ budget: "80" }))).toEqual([]);
  });

  it("reports the budget issue with the CHF price text and the effective budget", () => {
    const [issue] = findIssues(validated(farMain), reviewCtx({ budget: "80", budgetChf: 30 }));
    expect(issue).toMatchObject({ kind: "budget", placeName: "Far Bar", price: "$$$", priceText: "about CHF 50 to 90", budgetChf: 30, maxLevel: 2 });
  });

  it("leaves a pinned place and a place without a price alone", () => {
    const noPrice = new Map([...allowed, ["far", { ...far, priceLevel: null }]]);

    expect(reviewPlan(validated(farMain), reviewCtx({ budget: "30" }, ["far"]))).toEqual([]);
    expect(reviewPlan(validated(farMain), { ...reviewCtx({ budget: "30" }), allowed: noPrice })).toEqual([]);
  });

  it("reports a timeline stop that is closed at its planned time, with when it opens", () => {
    const early = input({ timeline: [{ time: "13:00", placeId: "dinner", label: "Lunch" }, { time: "15:00", placeId: "late", label: "Drinks" }], sections: [input().sections[0], { heading: "Drinks", subtitle: "", places: [{ placeId: "late", why: "Open late", highlight: null }] }] });

    const problems = reviewPlan(validated(early), reviewCtx({}));

    expect(problems).toEqual(["Late Bar (ref-late) is closed at 15:00 on this Friday plan. It opens again at 18:00. Move the stop to a time it is open, or use a place that is open then."]);
  });
});

describe("reviewMessage and priceLevelNumber", () => {
  it("lists the problems and asks for one corrected plan", () => {
    const text = reviewMessage(["First problem.", "Second problem."]);

    expect(text).toContain("- First problem.\n- Second problem.");
    expect(text).toContain("Call present_plan again with the full corrected plan.");
  });

  it("maps Google price levels to 0 to 4 and keeps unknown as null", () => {
    expect(priceLevelNumber("PRICE_LEVEL_FREE")).toBe(0);
    expect(priceLevelNumber("PRICE_LEVEL_VERY_EXPENSIVE")).toBe(4);
    expect(priceLevelNumber(null)).toBeNull();
  });
});
