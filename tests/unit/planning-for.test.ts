import { describe, expect, it } from "vitest";
import { planningChips } from "@/components/thinking/planningFor";
import { EMPTY_CONTEXT } from "@/lib/plan/url";

describe("planningChips", () => {
  it("turns the context into readable chips, then adds the model's tags without repeats", () => {
    const chips = planningChips({ ...EMPTY_CONTEXT, who: "friends", size: 3, when: "tonight", budget: "30" }, ["Cheap bite", "3 people", "cheap bite"]);
    expect(chips).toEqual(["Friends", "3 people", "Tonight", "Under CHF 30", "Cheap bite"]);
  });

  it("leaves out tags that only restate who and how many", () => {
    const chips = planningChips({ ...EMPTY_CONTEXT, who: "friends", size: 3, when: "now", budget: "80" }, ["Views", "Dinner", "Nightlife", "3 friends"]);
    expect(chips).toEqual(["Friends", "3 people", "Today", "Under CHF 80", "Views", "Dinner", "Nightlife"]);
  });

  it("is empty when nothing is known", () => {
    expect(planningChips(EMPTY_CONTEXT, [])).toEqual([]);
  });

  it("uses singular for one person and drops blank tags", () => {
    expect(planningChips({ ...EMPTY_CONTEXT, size: 1 }, ["  "])).toEqual(["1 person"]);
  });
});
