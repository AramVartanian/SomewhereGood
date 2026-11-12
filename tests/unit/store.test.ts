import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSearch, saveSearch } from "@/lib/plan/store";
import { isFixtureMode } from "@/lib/env";
import { place } from "./fixtures";

describe("search store", () => {
  it("saves and loads a search for refinement", async () => {
    const value = {
      request: "Sushi",
      location: "Zurich",
      plan: { searchId: "a", request: "Sushi", location: "Zurich", title: "T", needs: [], timeline: [], sections: [] },
      places: [place("p1", 47.37, 8.54)],
    };
    await saveSearch("a", value);
    expect(await loadSearch("a")).toEqual(value);
    expect(await loadSearch("missing")).toBeNull();
  });
});

describe("env", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads fixture mode", () => {
    vi.stubEnv("PLAN_FIXTURES", "1");
    expect(isFixtureMode()).toBe(true);
    vi.stubEnv("PLAN_FIXTURES", "0");
    expect(isFixtureMode()).toBe(false);
  });
});
