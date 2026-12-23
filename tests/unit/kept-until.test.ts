import { describe, expect, it } from "vitest";
import { keptUntil } from "@/lib/plans/library";

const DAY = 24 * 60 * 60 * 1000;

describe("keptUntil", () => {
  it("keeps a plan that was not saved for 30 days after its last change", () => {
    expect(keptUntil({ kept: false, touchedAt: 1_000 })).toBe(1_000 + 30 * DAY);
  });

  it("keeps a saved plan for a year after it was saved", () => {
    expect(keptUntil({ kept: true, touchedAt: 1_000 })).toBe(1_000 + 365 * DAY);
  });
});
