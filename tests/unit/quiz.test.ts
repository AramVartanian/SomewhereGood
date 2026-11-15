import { describe, expect, it } from "vitest";
import { answersToContext, answersToRequest, EMPTY_ANSWERS } from "@/lib/plan/quiz";

describe("questionnaire", () => {
  const answers = {
    ...EMPTY_ANSWERS,
    who: "parents" as const,
    size: 3,
    budget: "80" as const,
    duration: "16" as const,
    distance: "60" as const,
    vibes: ["culture" as const, "views" as const],
    energy: "1" as const,
    extra: "My dad loves trains.",
  };

  it("turns answers into a natural request", () => {
    expect(answersToRequest(answers)).toBe(
      "Parents, 3 people. Budget per person: Under CHF 80. Time: The whole weekend. Max travel: Day-trip distance. Into: culture & museums, views. Energy: Chill. My dad loves trains.",
    );
  });

  it("maps answers onto the plan context", () => {
    expect(answersToContext(answers)).toEqual({ who: "parents", size: 3, budget: "80", when: "weekend", distance: "60", energy: "1" });
    expect(answersToContext({ ...answers, duration: "4" }).when).toBeNull();
  });

  it("handles a mostly empty questionnaire", () => {
    expect(answersToRequest({ ...EMPTY_ANSWERS, size: 1 })).toBe("Friends, 1 person.");
  });
});

describe("custom answers", () => {
  it("uses the user's own words where no tile was picked", () => {
    const text = answersToRequest({
      ...EMPTY_ANSWERS,
      size: 4,
      custom: { who: "My cousins from Berlin", budget: "around CHF 50", vibes: "street art", energy: "jet-lagged" },
      vibes: ["food"],
    });
    expect(text).toBe("My cousins from Berlin, 4 people. Budget per person: around CHF 50. Into: good food, street art. Energy: jet-lagged.");
  });

  it("prefers a picked tile and ignores blank custom text", () => {
    const text = answersToRequest({ ...EMPTY_ANSWERS, who: "parents", custom: { who: "   ", duration: "an evening" } });
    expect(text).toBe("Parents, 2 people. Time: an evening.");
  });
});

describe("when question", () => {
  it("adds the day to the request and the plan settings", () => {
    const a = { ...EMPTY_ANSWERS, who: "partner" as const, when: "tonight" as const };
    expect(answersToRequest(a)).toBe("A date / partner, 2 people. When: Tonight.");
    expect(answersToContext(a).when).toBe("tonight");
    expect(answersToRequest({ ...EMPTY_ANSWERS, custom: { when: "Saturday afternoon" } })).toBe("Friends, 2 people. When: Saturday afternoon.");
  });
});
