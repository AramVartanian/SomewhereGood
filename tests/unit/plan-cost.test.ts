import { describe, expect, it } from "vitest";
import { budgetLimit, costLine, estimateCost, placeCost, priceText, type CostEstimate } from "@/lib/plan/cost";
import type { PlanContext, PlanSection } from "@/lib/plan/types";
import { plan, planPlace } from "./eval-fixtures";

const NO_CONTEXT: PlanContext = { who: null, size: null, budget: null, when: null, distance: null, energy: null };

function ctx(extra: Partial<PlanContext>): PlanContext {
  return { ...NO_CONTEXT, ...extra };
}

function estimate(extra: Partial<CostEstimate> = {}): CostEstimate {
  return { minChf: 60, maxChf: 110, counted: 2, unknown: [], anyEstimate: true, multiDay: false, onlyFreeOrCheap: false, ...extra };
}

function section(heading: string, ...places: ReturnType<typeof planPlace>[]): PlanSection {
  return { heading, subtitle: "", places };
}

describe("placeCost", () => {
  it("uses Google's range when present", () => {
    expect(placeCost(planPlace("a", { priceRange: { minChf: 20, maxChf: 40 } }))).toEqual({ minChf: 20, maxChf: 40, source: "google" });
  });

  it("keeps an open upper bound from Google and reads a missing lower bound as zero", () => {
    expect(placeCost(planPlace("a", { priceRange: { minChf: 100, maxChf: null } }))).toEqual({ minChf: 100, maxChf: null, source: "google" });
    expect(placeCost(planPlace("a", { priceRange: { minChf: null, maxChf: 30 } }))).toEqual({ minChf: 0, maxChf: 30, source: "google" });
  });

  it("falls back to the price label when Google's range is empty", () => {
    expect(placeCost(planPlace("a", { priceRange: { minChf: null, maxChf: null }, price: "$" }))).toEqual({ minChf: 10, maxChf: 25, source: "estimate" });
  });

  it("turns each price label into a Zurich range", () => {
    expect(placeCost(planPlace("a", { price: "Free" }))).toEqual({ minChf: 0, maxChf: 0, source: "estimate" });
    expect(placeCost(planPlace("a", { price: "$$" }))).toMatchObject({ minChf: 25, maxChf: 50 });
    expect(placeCost(planPlace("a", { price: "$$$" }))).toMatchObject({ minChf: 50, maxChf: 90 });
    expect(placeCost(planPlace("a", { price: "$$$$" }))).toMatchObject({ minChf: 90, maxChf: null });
  });

  it("never invents a price", () => {
    expect(placeCost(planPlace("a", { price: null }))).toBeNull();
    expect(placeCost(planPlace("a", { price: "€€" }))).toBeNull();
  });
});

describe("estimateCost", () => {
  it("adds up the first place of each section only", () => {
    const cost = estimateCost(plan());
    expect(cost).toEqual({ minChf: 50, maxChf: 100, counted: 2, unknown: [], anyEstimate: true, multiDay: false, onlyFreeOrCheap: false });
  });

  it("knows when every counted stop is Free or $", () => {
    const cheap = plan({ sections: [section("Coffee", planPlace("a", { price: "$" })), section("Park", planPlace("b", { price: "Free" })), section("Walk", planPlace("w", { price: null }))] });
    expect(estimateCost(cheap).onlyFreeOrCheap).toBe(true);
    expect(estimateCost(plan({ sections: [section("Walk", planPlace("w", { price: null }))] })).onlyFreeOrCheap).toBe(false);
  });

  it("lists stops without a price and leaves them out of the range", () => {
    const p = plan({
      sections: [section("Dinner", planPlace("a", { priceRange: { minChf: 40, maxChf: 70 } })), section("Walk", planPlace("w", { name: "Lake walk", price: null }))],
    });
    expect(estimateCost(p)).toEqual({ minChf: 40, maxChf: 70, counted: 1, unknown: [{ id: "w", name: "Lake walk" }], anyEstimate: false, multiDay: false, onlyFreeOrCheap: false });
  });

  it("has no upper bound when any stop has none", () => {
    const p = plan({ sections: [section("Dinner", planPlace("a", { price: "$$$$" })), section("Drinks", planPlace("b", { price: "$" }))] });
    expect(estimateCost(p)).toMatchObject({ minChf: 100, maxChf: null });
  });

  it("counts nothing when every stop is unknown", () => {
    const p = plan({ sections: [section("Walk", planPlace("a", { price: null }))] });
    expect(estimateCost(p)).toMatchObject({ minChf: 0, maxChf: 0, counted: 0, unknown: [{ id: "a", name: "Place a" }] });
  });

  it("skips empty sections", () => {
    expect(estimateCost(plan({ sections: [section("Empty"), section("Dinner", planPlace("a"))] }))).toMatchObject({ counted: 1, unknown: [] });
  });

  it("covers all days of a multi-day plan with an empty timeline", () => {
    const p = plan({
      timeline: [],
      sections: [
        section("Day 1: Old town", planPlace("a", { price: "$$" }), planPlace("a2", { price: "$$$$" })),
        section("Day 2: Lake", planPlace("b", { price: "$" })),
      ],
    });
    expect(estimateCost(p)).toMatchObject({ minChf: 35, maxChf: 75, counted: 2, multiDay: true });
  });

  it("is not multi-day when the plan has a timeline", () => {
    expect(estimateCost(plan({ sections: [section("Day 1: Old town", planPlace("a"))] })).multiDay).toBe(false);
  });
});

describe("budgetLimit", () => {
  it("prefers the typed amount over the bucket", () => {
    expect(budgetLimit(ctx({ budget: "30", budgetChf: 50 }))).toBe(50);
  });

  it("reads the bucket otherwise", () => {
    expect(budgetLimit(ctx({ budget: "30" }))).toBe(30);
    expect(budgetLimit(ctx({ budget: "80", budgetChf: null }))).toBe(80);
    expect(budgetLimit(ctx({ budget: "0" }))).toBe(0);
  });

  it("gives no limit for no limit, no budget or no context", () => {
    expect(budgetLimit(ctx({ budget: "999" }))).toBeNull();
    expect(budgetLimit(ctx({}))).toBeNull();
    expect(budgetLimit(null)).toBeNull();
    expect(budgetLimit(undefined)).toBeNull();
  });
});

describe("costLine", () => {
  it("states the range per person, rounded to the nearest 5", () => {
    expect(costLine(estimate({ minChf: 58, maxChf: 112 }), NO_CONTEXT)).toBe("About CHF 60 to 110 per person.");
  });

  it("says one figure when the rounded ends meet", () => {
    expect(costLine(estimate({ minChf: 39, maxChf: 41 }), null)).toBe("About CHF 40 per person.");
  });

  it("says From when a stop has no upper bound", () => {
    expect(costLine(estimate({ minChf: 140, maxChf: null }), NO_CONTEXT)).toBe("From about CHF 140 per person.");
  });

  it("names how many stops have no listed price", () => {
    expect(costLine(estimate({ unknown: [{ id: "w", name: "Walk" }] }), null)).toBe("About CHF 60 to 110 per person. 1 stop has no listed price.");
    const two = [
      { id: "w", name: "Walk" },
      { id: "v", name: "View" },
    ];
    expect(costLine(estimate({ unknown: two }), null)).toBe("About CHF 60 to 110 per person. 2 stops have no listed price.");
  });

  it("shows nothing when every stop is unknown", () => {
    expect(costLine(estimate({ counted: 0, minChf: 0, maxChf: 0, unknown: [{ id: "w", name: "Walk" }] }), NO_CONTEXT)).toBeNull();
  });

  it("covers all days on a multi-day plan", () => {
    expect(costLine(estimate({ multiDay: true }), null)).toBe("About CHF 60 to 110 per person for all days.");
  });

  it("says when only free stops are counted", () => {
    expect(costLine(estimate({ minChf: 0, maxChf: 0 }), null)).toBe("Nothing to pay at the stops.");
    expect(costLine(estimate({ minChf: 0, maxChf: 0 }), ctx({ budget: "0" }))).toBe("Nothing to pay at the stops, as you asked.");
  });

  it("is inside the budget when the upper bound is at or under it", () => {
    expect(costLine(estimate({ minChf: 60, maxChf: 80 }), ctx({ budget: "80" }))).toBe("About CHF 60 to 80 per person, inside your CHF 80 budget.");
    expect(costLine(estimate({ minChf: 60, maxChf: 79 }), ctx({ budgetChf: 80 }))).toContain("inside your CHF 80 budget");
  });

  it("qualifies inside when some stops have no price", () => {
    const line = costLine(estimate({ minChf: 20, maxChf: 40, unknown: [{ id: "w", name: "Walk" }] }), ctx({ budgetChf: 50 }));
    expect(line).toBe("About CHF 20 to 40 per person, inside your CHF 50 budget for the stops with a price. 1 stop has no listed price.");
  });

  it("may go over when the range straddles the budget", () => {
    expect(costLine(estimate({ minChf: 40, maxChf: 81 }), ctx({ budgetChf: 50 }))).toContain("may go over your CHF 50 budget");
    expect(costLine(estimate({ minChf: 50, maxChf: 90 }), ctx({ budgetChf: 50 }))).toContain("may go over your CHF 50 budget");
    expect(costLine(estimate({ minChf: 40, maxChf: null }), ctx({ budgetChf: 50 }))).toContain("may go over your CHF 50 budget");
  });

  it("is over when the lower bound is above the budget", () => {
    expect(costLine(estimate({ minChf: 31, maxChf: 60 }), ctx({ budget: "30" }))).toBe("About CHF 30 to 60 per person, over your CHF 30 budget.");
    expect(costLine(estimate({ minChf: 100, maxChf: null }), ctx({ budget: "80" }))).toContain("over your CHF 80 budget");
  });

  it("judges a free budget in plain words", () => {
    expect(costLine(estimate({ minChf: 0, maxChf: 25 }), ctx({ budget: "0" }))).toContain("may not be free");
    expect(costLine(estimate({ minChf: 10, maxChf: 25 }), ctx({ budget: "0" }))).toContain(", not free.");
  });

  it("says nothing about a free budget when every counted stop is Free or $, as the planner allows", () => {
    expect(costLine(estimate({ minChf: 10, maxChf: 25, onlyFreeOrCheap: true }), ctx({ budget: "0" }))).toBe("About CHF 10 to 25 per person.");
    expect(costLine(estimate({ minChf: 10, maxChf: 25, onlyFreeOrCheap: true }), ctx({ budgetChf: 20 }))).toContain("may go over your CHF 20 budget");
  });

  it("gives no budget verdict for a plan over several days", () => {
    expect(costLine(estimate({ multiDay: true, minChf: 200, maxChf: 300 }), ctx({ budgetChf: 50 }))).toBe("About CHF 200 to 300 per person for all days.");
  });

  it("gives no verdict with no limit", () => {
    expect(costLine(estimate(), ctx({ budget: "999" }))).toBe("About CHF 60 to 110 per person.");
  });
});

describe("priceText", () => {
  it("shows Google's range plainly", () => {
    expect(priceText(planPlace("a", { priceRange: { minChf: 25, maxChf: 50 } }))).toBe("CHF 25 to 50");
    expect(priceText(planPlace("a", { priceRange: { minChf: 20.5, maxChf: 30 } }))).toBe("CHF 21 to 30");
  });

  it("marks the price level range as an estimate", () => {
    expect(priceText(planPlace("a", { price: "$$" }))).toBe("about CHF 25 to 50");
    expect(priceText(planPlace("a", { price: "$$$$" }))).toBe("from about CHF 90");
  });

  it("handles open and missing ends of Google's range", () => {
    expect(priceText(planPlace("a", { priceRange: { minChf: 100, maxChf: null } }))).toBe("from CHF 100");
    expect(priceText(planPlace("a", { priceRange: { minChf: null, maxChf: 30 } }))).toBe("up to CHF 30");
    expect(priceText(planPlace("a", { priceRange: { minChf: 30, maxChf: 30 } }))).toBe("CHF 30");
  });

  it("says Free for free places and nothing when unknown", () => {
    expect(priceText(planPlace("a", { price: "Free" }))).toBe("Free");
    expect(priceText(planPlace("a", { price: null }))).toBeNull();
  });
});
