import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { aiEnabled, allowShareLookups, check, plansPerDay, plansPerHour, SHARE_LOOKUPS_PER_DAY } from "@/lib/ratelimit";

const planRequest = () =>
  new NextRequest("http://localhost/api/plan", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify({ request: "Dinner with my parents" }),
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.doUnmock("@/lib/ratelimit");
});

describe("limits", () => {
  it("bounds the hourly and daily plan limits", () => {
    expect(plansPerHour("60")).toBe(60);
    expect(plansPerDay(undefined)).toBe(500);
    expect(plansPerDay("2000")).toBe(2000);
    expect(plansPerDay("0")).toBe(500);
    expect(plansPerDay("999999")).toBe(500);
  });

  it("reads the kill switch, defaulting to on", () => {
    expect(aiEnabled(undefined)).toBe(true);
    expect(aiEnabled("true")).toBe(true);
    expect(aiEnabled("false")).toBe(false);
    expect(aiEnabled(" FALSE ")).toBe(false);
  });

  it("lets requests through when no limiter store is configured (local dev)", async () => {
    expect(await check("plan", "203.0.113.7")).toEqual({ ok: true, retryAfterS: 0 });
    expect(await allowShareLookups(3)).toBe(true);
  });

  it("caps Place Details lookups from shared links per day across everyone", async () => {
    expect(SHARE_LOOKUPS_PER_DAY).toBe(2000);
    expect(await allowShareLookups(0)).toBe(true);
  });
});

describe("plan route guards", () => {
  it("turns planning off with AI_ENABLED=false", async () => {
    vi.stubEnv("AI_ENABLED", "false");
    vi.stubEnv("PLAN_FIXTURES", "0");
    const { POST } = await import("@/app/api/plan/route");
    const res = await POST(planRequest());
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('"code":"ai_unavailable"');
  });

  it("answers 429 with Retry-After when a limit is hit", async () => {
    vi.stubEnv("PLAN_FIXTURES", "0");
    vi.doMock("@/lib/ratelimit", async (importOriginal) => {
      const real = await importOriginal<typeof import("@/lib/ratelimit")>();
      return { ...real, checkPlan: async () => ({ ok: false, retryAfterS: 120 }) };
    });
    const { POST } = await import("@/app/api/plan/route");
    const res = await POST(planRequest());
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(await res.text()).toContain('"code":"rate_limited"');
  });
});
