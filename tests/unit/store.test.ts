import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSearch, saveSearch } from "@/lib/plan/store";
import { isFixtureMode } from "@/lib/env";
import { place } from "./fixtures";

describe("search store", () => {
  it("saves and loads a search for refinement", async () => {
    const value = {
      request: "Sushi",
      location: "Zurich",
      plan: { searchId: "a", request: "Sushi", location: "Zurich", title: "T", needs: [], reply: "", followUps: [], dayName: "Friday", legs: [], timeline: [], sections: [] },
      places: [place("p1", 47.37, 8.54)],
    };
    await saveSearch("a", value);
    expect(await loadSearch("a")).toEqual(value);
    expect(await loadSearch("missing")).toBeNull();
  });
});

describe("env", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("treats empty optional variables as unset", async () => {
    vi.resetModules();
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "test-key");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("ADMIN_PASSWORD", "  ");
    const { serverEnv } = await import("@/lib/env");
    expect(serverEnv().DATABASE_URL).toBeUndefined();
    expect(serverEnv().ANTHROPIC_MODEL).toBe("claude-sonnet-5-5");
  });

  it("reads the plan rate limit with a safe default", async () => {
    const { plansPerHour } = await import("@/lib/ratelimit");
    expect(plansPerHour("60")).toBe(60);
    expect(plansPerHour(undefined)).toBe(6);
    expect(plansPerHour("0")).toBe(6);
    expect(plansPerHour("abc")).toBe(6);
    expect(plansPerHour("100000")).toBe(6);
  });

  it("reads fixture mode", () => {
    vi.stubEnv("PLAN_FIXTURES", "1");
    expect(isFixtureMode()).toBe(true);
    vi.stubEnv("PLAN_FIXTURES", "0");
    expect(isFixtureMode()).toBe(false);
  });

  it("never reads fixture mode on a Vercel deployment, even with the flag set", () => {
    vi.stubEnv("PLAN_FIXTURES", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isFixtureMode()).toBe(false);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(isFixtureMode()).toBe(false);
    vi.stubEnv("VERCEL_ENV", "development");
    expect(isFixtureMode()).toBe(true);
  });
});
