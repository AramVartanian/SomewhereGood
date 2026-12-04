import { describe, expect, it } from "vitest";
import { formatDate, formatInterval, formatPercent, formatSeconds, formatUsd, modelLabel } from "@/lib/results/format";

describe("results formatting", () => {
  it("writes dates out", () => {
    expect(formatDate("2026-12-04")).toBe("4 December 2026");
    expect(formatDate("2026-12-03T23:04:14.826Z")).toBe("3 December 2026");
    expect(formatDate("soon")).toBe("soon");
    expect(formatDate("2026-13-01")).toBe("2026-13-01");
  });

  it("formats percentages with one decimal, and none for whole numbers", () => {
    expect(formatPercent(0.987)).toBe("98.7%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatInterval({ low: 0.9493, high: 1 })).toBe("94.9% to 100%");
  });

  it("names models", () => {
    expect(modelLabel("claude-sonnet-5-5")).toBe("Sonnet 5.5");
    expect(modelLabel("something-else")).toBe("something-else");
  });

  it("formats seconds and dollars", () => {
    expect(formatSeconds(14.44)).toBe("14.4 s");
    expect(formatUsd(0.0240)).toBe("$0.024");
    expect(formatUsd(0.00080773)).toBe("$0.0008");
    expect(formatUsd(1.5)).toBe("$1.50");
  });
});
