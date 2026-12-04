import { describe, expect, it } from "vitest";
import { asksForChange, honestRefinement, isQuestion, planUnchanged, UNCHANGED_REPLY } from "@/lib/agent/refine-reply";
import { RAIN_SWITCH } from "@/lib/plan/rain";
import type { Plan, PlanPlace, TimelineStop } from "@/lib/plan/types";

function place(id: string, isMain: boolean): PlanPlace {
  return {
    id, number: 1, name: `Place ${id}`, address: "", lat: 0, lng: 0, rating: null, ratingCount: null, price: null, category: null,
    hoursOnPlannedDay: null, googleMapsUri: "", websiteUri: null, photo: null, why: "fits", highlight: null, isMain, pinLabel: "1",
    plannedTime: null, openAtPlannedTime: null, openUntil: null, opensAt: null,
  };
}

const stop = (placeId: string, time: string): TimelineStop => ({ time, label: "Stop", placeId, placeName: `Place ${placeId}`, number: 1, minutesFromPrevious: null });

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    searchId: "s1", request: "r", location: "Zurich", title: "Cake and a view", needs: [], reply: "Done, the walks are shorter now.",
    followUps: [{ question: "Sweet or savoury?", options: ["Sweet", "Savoury"] }], dayName: "Sunday",
    timeline: [stop("cafe", "14:00"), stop("view", "15:30")],
    sections: [
      { heading: "Cake", subtitle: "", places: [place("cafe", true), place("cafe2", false)] },
      { heading: "View", subtitle: "", places: [place("view", true)] },
    ],
    legs: [],
    ...overrides,
  };
}

describe("planUnchanged", () => {
  it("is true for the same title, places and times, whatever the other text says", () => {
    const reworded = plan({ searchId: "s2", reply: "New words", sections: [{ ...plan().sections[0], heading: "Coffee", subtitle: "New" }, plan().sections[1]] });

    expect(planUnchanged(plan(), reworded)).toBe(true);
  });

  it("is false when the title or an alternative changed", () => {
    const retitled = plan({ title: "Another title" });
    const newAlternative = plan({ sections: [{ ...plan().sections[0], places: [place("cafe", true), place("other", false)] }, plan().sections[1]] });

    expect(planUnchanged(plan(), retitled)).toBe(false);
    expect(planUnchanged(plan(), newAlternative)).toBe(false);
  });

  it("is false when a main place, a time or the number of sections changed", () => {
    const swapped = plan({ sections: [{ ...plan().sections[0], places: [place("cafe2", true)] }, plan().sections[1]] });
    const moved = plan({ timeline: [stop("cafe", "14:00"), stop("view", "16:00")] });
    const shorter = plan({ sections: [plan().sections[0]], timeline: [stop("cafe", "14:00")] });

    expect(planUnchanged(plan(), swapped)).toBe(false);
    expect(planUnchanged(plan(), moved)).toBe(false);
    expect(planUnchanged(plan(), shorter)).toBe(false);
  });
});

describe("isQuestion and asksForChange", () => {
  it.each([
    "which tram do I take?",
    "How long is the walk from the cafe",
    "is it good for kids?",
    "Do they take cards",
    "Which is cheaper, the museum or the boat?",
    "Is the later table better?",
    "Where is the closer tram stop?",
  ])("reads %j as a question", (text) => {
    expect(isQuestion(text)).toBe(true);
  });

  it.each(["less walking please", "can you make it cheaper?", "Swap the last stop", "closer together"])("reads %j as a request to change", (text) => {
    expect(isQuestion(text)).toBe(false);
    expect(asksForChange(text)).toBe(true);
  });

  it.each(["thanks, looks great", "which tram do I take?", "perfect"])("does not read %j as a request to change", (text) => {
    expect(asksForChange(text)).toBe(false);
  });
});

describe("honestRefinement", () => {
  it("never replaces the reply for the rain switch request", () => {
    expect(honestRefinement(plan(), plan(), RAIN_SWITCH.request).reply).toBe(plan().reply);
  });

  it("leaves the reply alone for a question with a change word in it", () => {
    expect(honestRefinement(plan(), plan(), "Which is cheaper, the museum or the boat?").reply).toBe(plan().reply);
  });

  it("replaces the reply of an unchanged plan after a change request and keeps the follow-ups", () => {
    const result = honestRefinement(plan(), plan({ searchId: "s2" }), "less walking please");

    expect(result.reply).toBe(UNCHANGED_REPLY.closer);
    expect(result.reply).toContain("the plan is the same");
    expect(result.followUps).toEqual(plan().followUps);
  });

  it("picks a line that fits what was asked", () => {
    expect(honestRefinement(plan(), plan(), "make it cheaper").reply).toBe(UNCHANGED_REPLY.cheaper);
    expect(honestRefinement(plan(), plan(), "swap outdoor stops for indoor ones").reply).toBe(UNCHANGED_REPLY.other);
  });

  it("leaves the reply alone for a question, a message without a change request, or a changed plan", () => {
    const changed = plan({ timeline: [stop("cafe", "14:00"), stop("view", "16:00")] });

    expect(honestRefinement(plan(), plan(), "which tram do I take?").reply).toBe(plan().reply);
    expect(honestRefinement(plan(), plan(), "thanks!").reply).toBe(plan().reply);
    expect(honestRefinement(plan(), changed, "less walking").reply).toBe(plan().reply);
  });

  it("writes no long dashes", () => {
    const dash = String.fromCharCode(8212);

    expect(Object.values(UNCHANGED_REPLY).some((line) => line.includes(dash))).toBe(false);
  });
});
