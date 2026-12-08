import { describe, expect, it } from "vitest";
import { averageStars, FEEDBACK } from "@/lib/feedback";
import { ANCHORS, OBJECTIONS, OUTCOMES, PERSONAL_PRICE_CHF } from "@/lib/personalOffer";

describe("averageStars", () => {
  it("averages the ratings to one decimal", () => {
    const quotes = [
      { name: "A", age: null, quote: "x", stars: 5 },
      { name: "B", age: null, quote: "y", stars: 4 },
      { name: "C", age: null, quote: "z", stars: 4 },
    ];

    expect(averageStars(quotes)).toBe(4.3);
  });

  it("returns null when there are no ratings", () => {
    expect(averageStars([])).toBeNull();
  });

  it("keeps every guest rating between 1 and 5", () => {
    for (const q of FEEDBACK) {
      expect(q.stars).toBeGreaterThanOrEqual(1);
      expect(q.stars).toBeLessThanOrEqual(5);
    }
  });
});

describe("personal plan offer", () => {
  it("answers the common doubts: worth it, refund and cancelling", () => {
    const questions = OBJECTIONS.map((o) => o.question);

    expect(questions).toEqual(expect.arrayContaining(["Is it worth it?", "Can I get a refund?", "What if I forget to cancel?"]));
  });

  it("anchors the price against things that cost more", () => {
    expect(ANCHORS.length).toBeGreaterThanOrEqual(3);
    expect(PERSONAL_PRICE_CHF).toBeGreaterThan(0);
  });

  it("keeps all offer copy free of long dashes", () => {
    expect(JSON.stringify([OUTCOMES, ANCHORS, OBJECTIONS])).not.toMatch(/—/);
  });
});
