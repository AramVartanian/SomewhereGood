import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { aiEnabled, allowShareLookups, check, checkPhoto, clientIp, ipv6Network, plansPerDay, plansPerHour, SHARE_LOOKUPS_PER_DAY } from "@/lib/ratelimit";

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
  vi.restoreAllMocks();
});

describe("limits", () => {
  it("bounds the hourly and daily plan limits", () => {
    expect(plansPerHour("60")).toBe(60);
    expect(plansPerHour(undefined)).toBe(6);
    expect(plansPerDay(undefined)).toBe(150);
    expect(plansPerDay("2000")).toBe(2000);
    expect(plansPerDay("0")).toBe(150);
    expect(plansPerDay("999999")).toBe(150);
  });

  it("reads the kill switch, defaulting to on", () => {
    expect(aiEnabled(undefined)).toBe(true);
    expect(aiEnabled("true")).toBe(true);
    expect(aiEnabled("false")).toBe(false);
    expect(aiEnabled(" FALSE ")).toBe(false);
  });

  it("lets requests through when no limiter store is configured (local dev)", async () => {
    vi.stubEnv("VERCEL_ENV", "");
    expect(await check("plan", "203.0.113.7")).toEqual({ ok: true, retryAfterS: 0 });
    expect(await allowShareLookups(3)).toBe(true);
  });

  it("refuses the costly limits on a Vercel deployment with no limiter store", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const env of ["preview", "production"]) {
      vi.stubEnv("VERCEL_ENV", env);
      expect((await check("plan", "203.0.113.7")).ok).toBe(false);
      expect((await check("admin", "203.0.113.7")).ok).toBe(false);
      expect((await checkPhoto("203.0.113.7")).ok).toBe(false);
      expect(await allowShareLookups(3)).toBe(false);
      // Cheap buckets still pass, so the site itself keeps working.
      expect((await check("events", "203.0.113.7")).ok).toBe(true);
    }
  });

  it("counts IPv6 visitors per /64 and keeps IPv4 as is", () => {
    const ip = (value: string) => clientIp(new Headers({ "x-forwarded-for": value }));
    expect(ip("203.0.113.7, 10.0.0.1")).toBe("203.0.113.7");
    expect(ip("2001:db8:aa:bb:1:2:3:4")).toBe("2001:db8:aa:bb::/64");
    expect(ip("2001:db8:aa:bb:ffff:ffff:ffff:ffff")).toBe(ip("2001:db8:aa:bb::1"));
    expect(ipv6Network("2001:0db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipv6Network("[2001:db8::1]:443")).toBe("2001:db8:0:0::/64");
    expect(ipv6Network("::ffff:198.51.100.4")).toBe("198.51.100.4");
    expect(ipv6Network("not:an:address")).toBe("not:an:address");
  });

  it("refuses the daily caps but keeps counting the hourly ones when the store fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("@/lib/redis", () => ({ getRedis: () => ({}) }));
    vi.doMock("@upstash/ratelimit", () => {
      class Ratelimit {
        static slidingWindow() {
          return {};
        }
        async limit(): Promise<never> {
          throw new Error("store down");
        }
      }
      return { Ratelimit };
    });
    const limits = await import("@/lib/ratelimit");
    expect(await limits.check("planDaily", "global")).toEqual({ ok: false, retryAfterS: 60 });
    expect((await limits.check("photoDaily", "global")).ok).toBe(false);
    expect((await limits.check("plan", "203.0.113.9")).ok).toBe(true);
    expect(limits.isSharedCap("planVisitorDaily")).toBe(true);
    expect(limits.isSharedCap("plan")).toBe(false);
    vi.doUnmock("@/lib/redis");
    vi.doUnmock("@upstash/ratelimit");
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
