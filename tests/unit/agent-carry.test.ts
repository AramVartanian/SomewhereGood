import { describe, expect, it } from "vitest";
import { carriedPlaces, MAX_CARRIED_PLACES, shownPlaceIds } from "@/lib/agent/carry";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";

const place = (id: string) => ({ id }) as PlaceRecord;

function planShowing(ids: string[]): Plan {
  return {
    sections: [{ places: ids.map((id) => ({ id })) }],
    timeline: [],
    legs: [],
  } as unknown as Plan;
}

describe("carried places", () => {
  it("puts the places the plan showed before ones it only found", () => {
    const plan = planShowing(["b"]);
    const carried = carriedPlaces(plan, [place("a"), place("b"), place("c")]);
    expect(carried.map((p) => p.id)).toEqual(["b", "a", "c"]);
  });

  it("drops only places found but not shown when over the cap", () => {
    const found = Array.from({ length: 60 }, (_, i) => `f${i}`);
    const carried = carriedPlaces(planShowing(["f59"]), found.map(place), ["f58"]);
    expect(carried.slice(0, 2).map((p) => p.id)).toEqual(["f58", "f59"]);
    expect(carried).toHaveLength(MAX_CARRIED_PLACES);
  });

  it("keeps pinned places first, even when the plan did not show them", () => {
    const plan = planShowing(["a"]);
    const carried = carriedPlaces(plan, [place("a"), place("c")], ["c"]);
    expect(carried.map((p) => p.id)).toEqual(["c", "a"]);
  });

  it("never carries more than the cap, however long the chain of changes", () => {
    const ids = Array.from({ length: 200 }, (_, i) => `p${i}`);
    const carried = carriedPlaces(planShowing(ids), ids.map(place));
    expect(carried).toHaveLength(MAX_CARRIED_PLACES);
  });

  it("lists timeline and route places with the section places, once each", () => {
    const plan = {
      sections: [{ places: [{ id: "a" }] }],
      timeline: [{ placeId: "a" }, { placeId: "b" }],
      legs: [{ fromPlaceId: "b", toPlaceId: "c" }],
    } as unknown as Plan;
    expect(shownPlaceIds(plan)).toEqual(["a", "b", "c"]);
  });
});
