import { describe, expect, it } from "vitest";
import { parseCitySuggestions } from "@/lib/plan/citySuggestions";

describe("parseCitySuggestions", () => {
  it("keeps the three fields the picker uses and drops the rest", () => {
    const body = { cities: [{ location: "id-1", name: "Paris", detail: "France", extra: 1 }] };
    expect(parseCitySuggestions(body)).toEqual([{ location: "id-1", name: "Paris", detail: "France" }]);
  });

  it("accepts an empty list", () => {
    expect(parseCitySuggestions({ cities: [] })).toEqual([]);
  });

  it("rejects an answer with the wrong shape, so the typed name can still be used", () => {
    expect(() => parseCitySuggestions(null)).toThrow();
    expect(() => parseCitySuggestions({ cities: "Paris" })).toThrow();
    expect(() => parseCitySuggestions({ cities: [{ name: "Paris" }] })).toThrow();
    expect(() => parseCitySuggestions({ cities: [{ location: 1, name: "Paris", detail: "France" }] })).toThrow();
  });
});
