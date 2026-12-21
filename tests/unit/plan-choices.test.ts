import { describe, expect, it } from "vitest";
import { answerChoice, composeChange, SUGGESTIONS, toggleChoice } from "@/lib/plan/choices";
import { planRequestSchema } from "@/lib/plan/request";

const late = answerChoice("How late?", "Past midnight");
const early = answerChoice("How late?", "Home by 10");
const fine = answerChoice("What kind of dinner?", "Fine dining");

describe("picking changes", () => {
  it("picks, keeps the others, and takes back on the second tap", () => {
    const picked = toggleChoice(toggleChoice([], late), fine);
    expect(picked).toEqual([late, fine]);
    expect(toggleChoice(picked, late)).toEqual([fine]);
  });

  it("has nothing to send while nothing is picked or typed", () => {
    expect(composeChange([], "  ")).toBeNull();
    expect(composeChange([], "ok")).toBeNull();
  });

  it("sends typed text alone as it is", () => {
    expect(composeChange([], " We are 8 now ")).toEqual({ display: "We are 8 now", request: "We are 8 now", read: "We are 8 now" });
  });

  it("puts answers, suggestions and words into one change", () => {
    const change = composeChange([late, early, fine, SUGGESTIONS[0]], "We are 8 now");
    expect(change?.display).toBe("Past midnight, Home by 10, Fine dining, Make it cheaper. We are 8 now");
    expect(change?.request).toBe(
      'My answer to "How late?": Past midnight and Home by 10. My answer to "What kind of dinner?": Fine dining. Make it cheaper. We are 8 now Update the current plan with all of this and keep what still fits.',
    );
  });

  it("reads settings from answers and own words, never from a suggestion", () => {
    expect(composeChange([SUGGESTIONS[3]], "")?.read).toBe("");
    expect(composeChange([fine, SUGGESTIONS[3]], "For 8")?.read).toBe("Fine dining. For 8");
  });

  it("stays within what the server accepts", () => {
    const all = [late, early, fine, ...SUGGESTIONS];
    const change = composeChange(all, "x".repeat(500))!;
    expect(planRequestSchema.safeParse({ request: change.request, asked: change.display }).success).toBe(true);
  });
});
