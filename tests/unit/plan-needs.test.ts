import { describe, expect, it } from "vitest";
import { withoutContextRepeats } from "@/lib/plan/needs";
import { EMPTY_CONTEXT } from "@/lib/plan/url";
import type { PlanContext } from "@/lib/plan/types";

const FRIENDS_SIX: PlanContext = { ...EMPTY_CONTEXT, who: "friends", size: 6, when: "sunday", budgetChf: 50 };

describe("withoutContextRepeats", () => {
  it("drops group sizes that the settings already hold", () => {
    expect(withoutContextRepeats(["6 people", "6 friends", "Group of 6", "For 6", "6 guests", "Rooftop"], FRIENDS_SIX)).toEqual(["Rooftop"]);
  });

  it("drops a label that only restates who and how many", () => {
    const context: PlanContext = { ...EMPTY_CONTEXT, who: "friends", size: 3 };
    expect(withoutContextRepeats(["Views", "Dinner", "Nightlife", "3 friends"], context)).toEqual(["Views", "Dinner", "Nightlife"]);
  });

  it("drops the who label and its plain synonyms", () => {
    expect(withoutContextRepeats(["Friends", "With friends", "Sushi"], FRIENDS_SIX)).toEqual(["Sushi"]);
    expect(withoutContextRepeats(["Date night", "Partner", "A date"], { ...EMPTY_CONTEXT, who: "partner" })).toEqual(["Date night"]);
    expect(withoutContextRepeats(["Kids", "With kids", "Kid-friendly"], { ...EMPTY_CONTEXT, who: "kids" })).toEqual(["Kid-friendly"]);
  });

  it("drops day words when the day is known", () => {
    expect(withoutContextRepeats(["Sunday", "Sunday brunch", "Lake"], FRIENDS_SIX, { dayName: "Sunday" })).toEqual(["Sunday brunch", "Lake"]);
    expect(withoutContextRepeats(["Tonight", "Today", "This weekend", "Tomorrow"], { ...EMPTY_CONTEXT, when: "tonight" })).toEqual([]);
  });

  it("drops budget amounts and budget words when a budget is set", () => {
    expect(withoutContextRepeats(["About CHF 50 each", "CHF 50", "Under CHF 50 per person", "50 CHF", "Budget-friendly", "Cheap eats"], FRIENDS_SIX)).toEqual(["Cheap eats"]);
    expect(withoutContextRepeats(["Under CHF 80"], { ...EMPTY_CONTEXT, budget: "80" })).toEqual([]);
  });

  it("keeps labels that add something", () => {
    expect(withoutContextRepeats(["Rooftop dinner for 6", "Wine bar", "Brunch on Sunday"], FRIENDS_SIX)).toEqual(["Rooftop dinner for 6", "Wine bar", "Brunch on Sunday"]);
  });

  it("keeps a restatement when the settings do not hold that part", () => {
    expect(withoutContextRepeats(["6 people", "Friends", "Sunday", "CHF 50"], EMPTY_CONTEXT)).toEqual(["6 people", "Friends", "Sunday", "CHF 50"]);
  });

  it("keeps a size or day that disagrees with the settings", () => {
    expect(withoutContextRepeats(["8 people", "Saturday"], FRIENDS_SIX, { dayName: "Sunday" })).toEqual(["8 people", "Saturday"]);
  });

  it("drops a label made only of restated parts", () => {
    expect(withoutContextRepeats(["Friends, 6 people", "6 people · Sunday"], FRIENDS_SIX, { dayName: "Sunday" })).toEqual([]);
  });

  it("drops blank labels and keeps order", () => {
    expect(withoutContextRepeats(["  ", "Views", "Dinner"], FRIENDS_SIX)).toEqual(["Views", "Dinner"]);
  });
});
