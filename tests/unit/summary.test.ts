import { describe, expect, it } from "vitest";
import { isExampleText } from "@/lib/plan/examples";
import { detailLabels } from "@/lib/plan/summary";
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
