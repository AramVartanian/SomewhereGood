import { describe, expect, test } from "vitest";
import { fitPoints } from "@/lib/routes/fit";

const main = (lat: number, lng: number) => ({ lat, lng, isMain: true });
const alt = (lat: number, lng: number) => ({ lat, lng, isMain: false });

describe("fitPoints", () => {
  test("frames only the main stops when there are any", () => {
    // Arrange
    const places = [main(47.37, 8.54), alt(47.45, 8.6), main(47.36, 8.53)];

    // Act
    const points = fitPoints(places, []);

    // Assert
    expect(points).toEqual([
      { lat: 47.37, lng: 8.54 },
      { lat: 47.36, lng: 8.53 },
    ]);
  });

  test("falls back to every place when no stop is a main pick", () => {
    const points = fitPoints([alt(47.37, 8.54), alt(47.38, 8.55)], []);

    expect(points).toHaveLength(2);
  });

  test("includes the drawn route so the whole way stays in view", () => {
    const route = [{ lat: 47.35, lng: 8.52 }];

    const points = fitPoints([main(47.37, 8.54)], route);

    expect(points).toEqual([{ lat: 47.37, lng: 8.54 }, { lat: 47.35, lng: 8.52 }]);
  });

  test("returns nothing for an empty plan", () => {
    expect(fitPoints([], [])).toEqual([]);
  });
});
