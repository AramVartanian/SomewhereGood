import { describe, expect, it } from "vitest";
import { FLOW_QUESTIONS } from "@/components/quiz/questions";

describe("guided start questions", () => {
  it("asks for every setting the plan settings sheet offers", () => {
    const asked = FLOW_QUESTIONS.map((q) => (q.kind === "one" ? q.key : q.kind));
    for (const setting of ["who", "size", "when", "budget", "distance", "energy"]) {
      expect(asked).toContain(setting);
    }
  });

  it("asks how far right after the budget", () => {
    const keys = FLOW_QUESTIONS.map((q) => (q.kind === "one" ? q.key : q.kind));
    expect(keys.indexOf("distance")).toBe(keys.indexOf("budget") + 1);
  });
});
