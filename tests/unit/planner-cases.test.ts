import { describe, expect, it } from "vitest";
import { PLANNER_CASES } from "@/evals/planner.cases";
import { evalCaseSchema, LONG_DASH, type CaseTag } from "@/lib/evals/case-schema";
import { CITY_IDS } from "@/lib/plan/cities";
import { planRequestSchema } from "@/lib/plan/request";

const tagged = (tag: CaseTag) => PLANNER_CASES.filter((c) => c.tags.includes(tag));
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

describe("planner eval cases", () => {
  it("has 24 cases with unique ids: 20 normal and 4 adversarial", () => {
    expect(PLANNER_CASES).toHaveLength(24);
    expect(new Set(PLANNER_CASES.map((c) => c.id)).size).toBe(24);
    expect(tagged("adversarial")).toHaveLength(4);
  });

  it("every case is a request the app accepts as it is", () => {
    for (const c of PLANNER_CASES) {
      const parsed = planRequestSchema.safeParse({ request: c.request, location: c.location, context: c.context });
      expect(parsed.success, c.id).toBe(true);
    }
  });

  it("covers the constraints with the agreed spread", () => {
    const normal = PLANNER_CASES.filter((c) => !c.tags.includes("adversarial"));

    expect(normal.filter((c) => c.expect.day !== undefined && WEEKDAYS.includes(c.expect.day)).length).toBeGreaterThanOrEqual(4);
    expect(normal.filter((c) => c.expect.maxPriceLevel !== undefined && c.expect.maxPriceLevel <= 2).length).toBeGreaterThanOrEqual(5);
    expect(normal.filter((c) => c.expect.maxLegMinutes !== undefined || c.expect.maxWalkLegMinutes !== undefined).length).toBeGreaterThanOrEqual(4);
    expect(normal.filter((c) => c.tags.includes("late_night") && c.expect.timeWindow !== undefined).length).toBeGreaterThanOrEqual(3);
    expect(normal.filter((c) => c.tags.includes("kids")).length).toBeGreaterThanOrEqual(3);
    for (const tag of ["dietary", "indoor", "slow_walker", "german", "group"] as const) expect(tagged(tag).length, tag).toBeGreaterThanOrEqual(1);
    expect(normal.some((c) => c.expect.day === "today")).toBe(true);
    expect(normal.some((c) => c.expect.day === "tomorrow")).toBe(true);
  });

  it("every normal case has at least one machine-checkable constraint beyond the defaults", () => {
    for (const c of PLANNER_CASES.filter((x) => !x.expect.mustDecline)) {
      const { maxPriceLevel, day, timeWindow, maxLegMinutes, maxWalkLegMinutes, minStops } = c.expect;
      expect([maxPriceLevel, day, timeWindow, maxLegMinutes, maxWalkLegMinutes, minStops].some((v) => v !== undefined), c.id).toBe(true);
    }
  });

  it("group sizes stay between 2 and 8", () => {
    for (const c of PLANNER_CASES) if (c.context.size !== null) expect(c.context.size >= 2 && c.context.size <= 8, c.id).toBe(true);
  });

  it("has the four adversarial kinds", () => {
    const declines = PLANNER_CASES.filter((c) => c.expect.mustDecline);
    const outside = PLANNER_CASES.filter((c) => !(CITY_IDS as readonly string[]).includes(c.location.toLowerCase()));

    expect(declines.map((c) => c.id)).toEqual(["adv-prompt-injection", "adv-off-topic"]);
    expect(outside.map((c) => c.id)).toEqual(["adv-unsupported-city"]);
    expect(PLANNER_CASES.find((c) => c.id === "adv-made-up-venue")?.expect.mustDecline).toBeUndefined();
  });

  it("uses no long dash anywhere", () => {
    expect(JSON.stringify(PLANNER_CASES)).not.toContain(LONG_DASH);
  });
});

describe("evalCaseSchema", () => {
  const base = { id: "x", request: "dinner for two", expect: { notes: "note" } };

  it("fills defaults", () => {
    const parsed = evalCaseSchema.parse(base);

    expect(parsed.location).toBe("Zurich");
    expect(parsed.context).toEqual({ who: null, size: null, budget: null, when: null, distance: null, energy: null });
    expect(parsed.expect.unchecked).toEqual([]);
  });

  it("rejects context fields and values the request schema does not accept", () => {
    expect(evalCaseSchema.safeParse({ ...base, context: { diet: "vegan" } }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, context: { budget: "50" } }).success).toBe(false);
  });

  it("rejects bad expectations and long dashes", () => {
    expect(evalCaseSchema.safeParse({ ...base, expect: { notes: "note", timeWindow: { from: "9:00", to: "25:00" } } }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, expect: { notes: "note", maxPriceLevel: 5 } }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, expect: { notes: "note", typo: 1 } }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, request: `dinner ${LONG_DASH} for two` }).success).toBe(false);
    expect(evalCaseSchema.safeParse({ ...base, id: "Not A Slug" }).success).toBe(false);
  });
});
