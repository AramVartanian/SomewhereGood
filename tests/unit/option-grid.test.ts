import { describe, expect, it } from "vitest";
import { desktopColumns } from "@/components/quiz/gridLayout";

describe("desktopColumns", () => {
  it("picks the column count that leaves no short last row", () => {
    expect(desktopColumns(6)).toBe(3);
    expect(desktopColumns(9)).toBe(3);
    expect(desktopColumns(3)).toBe(3);
    expect(desktopColumns(4)).toBe(2);
    expect(desktopColumns(8)).toBe(2);
  });

  it("falls back to three columns when neither divides evenly", () => {
    expect(desktopColumns(5)).toBe(3);
    expect(desktopColumns(7)).toBe(3);
  });
});
