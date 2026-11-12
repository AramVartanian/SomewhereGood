import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "@/lib/redis";

const PLANS_PER_HOUR = 10;

let limiter: Ratelimit | null = null;

function getLimiter(): Ratelimit | null {
  if (limiter) return limiter;
  const redis = getRedis();
  if (!redis) return null;
  limiter = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(PLANS_PER_HOUR, "1 h"), prefix: "rl:plan", analytics: false });
  return limiter;
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

/** Returns true when the request may proceed. Without Redis (local dev) nothing is limited. */
export async function allowPlan(ip: string): Promise<boolean> {
  const rl = getLimiter();
  if (!rl) return true;
  const { success } = await rl.limit(ip);
  return success;
}
