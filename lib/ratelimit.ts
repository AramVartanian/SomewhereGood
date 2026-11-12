import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "@/lib/redis";

type Bucket = "plan" | "paid" | "admin";

const DEFAULT_PLANS_PER_HOUR = 10;
const MAX_PLANS_PER_HOUR = 500;

/** PLAN_RATE_LIMIT_PER_HOUR overrides the default, e.g. higher while the team is testing. */
export function plansPerHour(raw: string | undefined): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PLANS_PER_HOUR ? n : DEFAULT_PLANS_PER_HOUR;
}

/** Plans cost money (Claude + Places), so they get the tightest limit. */
const LIMITS: Record<Bucket, { requests: number; window: `${number} ${"m" | "h"}` }> = {
  plan: { requests: plansPerHour(process.env.PLAN_RATE_LIMIT_PER_HOUR), window: "1 h" },
  paid: { requests: 5, window: "1 h" },
  admin: { requests: 10, window: "15 m" },
};

const limiters = new Map<Bucket, Ratelimit>();

function getLimiter(bucket: Bucket): Ratelimit | null {
  const existing = limiters.get(bucket);
  if (existing) return existing;
  const redis = getRedis();
  if (!redis) return null;
  const { requests, window } = LIMITS[bucket];
  const limiter = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(requests, window), prefix: `rl:${bucket}`, analytics: false });
  limiters.set(bucket, limiter);
  return limiter;
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

/** Returns true when the request may proceed. Without Redis (local dev) nothing is limited. */
export async function allow(bucket: Bucket, ip: string): Promise<boolean> {
  const rl = getLimiter(bucket);
  if (!rl) return true;
  const { success } = await rl.limit(ip);
  return success;
}

export async function allowPlan(ip: string): Promise<boolean> {
  return allow("plan", ip);
}
