import { describe, expect, it } from "vitest";
import { FLOW_QUESTIONS } from "@/components/quiz/questions";

describe("example placeholders", () => {
  it("labels every question's placeholder as an example", () => {
    const withPlaceholder = FLOW_QUESTIONS.filter((q) => "placeholder" in q);
    expect(withPlaceholder.length).toBeGreaterThan(0);
    for (const q of withPlaceholder) {
      expect(q.placeholder).toMatch(/^Example: /);
    }
  });
});
