import { describe, expect, it } from "vitest";
import { isExampleText } from "@/lib/plan/examples";
import { detailLabels, spokenSummary } from "@/lib/plan/summary";
import { EMPTY_CONTEXT } from "@/lib/plan/url";

describe("detailLabels", () => {
  it("shows neutral defaults when nothing is known", () => {
    expect(detailLabels(EMPTY_CONTEXT)).toEqual({ who: null, when: null, budget: null });
  });

  it("joins who and group size", () => {
    expect(detailLabels({ ...EMPTY_CONTEXT, who: "parents", size: 3 }).who).toBe("Parents · 3");
  });

  it("describes a size without a group", () => {
    expect(detailLabels({ ...EMPTY_CONTEXT, size: 1 }).who).toBe("1 person");
    expect(detailLabels({ ...EMPTY_CONTEXT, size: 4 }).who).toBe("4 people");
  });

  it("labels who alone, when and budget", () => {
    const labels = detailLabels({ ...EMPTY_CONTEXT, who: "friends", when: "tonight", budget: "80" });
    expect(labels).toEqual({ who: "Friends", when: "Tonight", budget: "Under CHF 80" });
  });
});

describe("isExampleText", () => {
  it("matches an example sentence, ignoring surrounding spaces and case", () => {
    expect(isExampleText("  my parents are visiting this weekend ")).toBe(true);
  });

  it("does not match edited or empty text", () => {
    expect(isExampleText("My parents are visiting this weekend, with a dog")).toBe(false);
    expect(isExampleText("")).toBe(false);
  });
});

describe("spokenSummary", () => {
  it("reads neutral defaults when nothing is known", () => {
    expect(spokenSummary(EMPTY_CONTEXT)).toBe("Planning for Anyone, Any time, Any budget");
  });

  it("says the group size in words, without a dot", () => {
    const text = spokenSummary({ ...EMPTY_CONTEXT, who: "friends", size: 5, when: "tonight", budget: "80" });
    expect(text).toBe("Planning for Friends, 5 people, Tonight, Under CHF 80");
    expect(text).not.toContain("·");
  });

  it("uses the singular for one person and handles a size alone", () => {
    expect(spokenSummary({ ...EMPTY_CONTEXT, who: "solo", size: 1 })).toContain("Just me, 1 person");
    expect(spokenSummary({ ...EMPTY_CONTEXT, size: 4 })).toContain("Planning for 4 people,");
  });
});
