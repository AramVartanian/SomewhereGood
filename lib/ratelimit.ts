import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { getRedis } from "@/lib/redis";

type Bucket = "plan" | "planDaily" | "paid" | "admin" | "events" | "photo" | "booking" | "bookingRun" | "bookingRunDaily" | "share" | "shareView" | "shareLookupsDaily";

const DEFAULT_PLANS_PER_HOUR = 10;
const MAX_PLANS_PER_HOUR = 500;
const DEFAULT_PLANS_PER_DAY = 500;
const MAX_PLANS_PER_DAY = 20_000;
const DEFAULT_BOOKING_LOOKUPS_PER_HOUR = 30;
const MAX_BOOKING_LOOKUPS_PER_HOUR = 500;
const BOOKING_RUNS_PER_HOUR = 5;
const BOOKING_RUNS_PER_DAY = 100;
/** Place Details lookups made by opening shared links, across all visitors. */
export const SHARE_LOOKUPS_PER_DAY = 2000;

function boundedInt(raw: string | undefined, fallback: number, max: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : fallback;
}

/** PLAN_RATE_LIMIT_PER_HOUR overrides the default, e.g. higher while the team is testing. */
export function plansPerHour(raw: string | undefined): number {
  return boundedInt(raw, DEFAULT_PLANS_PER_HOUR, MAX_PLANS_PER_HOUR);
}

/** PLAN_DAILY_CAP: plans per day across all visitors, the overall cost cap. */
export function plansPerDay(raw: string | undefined): number {
  return boundedInt(raw, DEFAULT_PLANS_PER_DAY, MAX_PLANS_PER_DAY);
}

/** BOOKING_RATE_LIMIT_PER_HOUR: booking system lookups per visitor per hour. Each one fetches a restaurant website. */
export function bookingLookupsPerHour(raw: string | undefined): number {
  return boundedInt(raw, DEFAULT_BOOKING_LOOKUPS_PER_HOUR, MAX_BOOKING_LOOKUPS_PER_HOUR);
}

/** Plans cost money (Claude + Places), so they get the tightest limits. Photos cost a Places call each. */
const LIMITS: Record<Bucket, { requests: number; window: `${number} ${"m" | "h" | "d"}` }> = {
  plan: { requests: plansPerHour(process.env.PLAN_RATE_LIMIT_PER_HOUR), window: "1 h" },
  planDaily: { requests: plansPerDay(process.env.PLAN_DAILY_CAP), window: "1 d" },
  paid: { requests: 5, window: "1 h" },
  admin: { requests: 10, window: "15 m" },
  events: { requests: 120, window: "10 m" },
  photo: { requests: 300, window: "1 h" },
  booking: { requests: bookingLookupsPerHour(process.env.BOOKING_RATE_LIMIT_PER_HOUR), window: "1 h" },
  // A browser agent run costs many model turns, so it is limited like a plan and capped per day.
  bookingRun: { requests: BOOKING_RUNS_PER_HOUR, window: "1 h" },
  bookingRunDaily: { requests: BOOKING_RUNS_PER_DAY, window: "1 d" },
  // Making a link is cheap; opening one can cost Place Details calls, so both are bounded.
  share: { requests: 20, window: "1 h" },
  shareView: { requests: 60, window: "1 h" },
  shareLookupsDaily: { requests: SHARE_LOOKUPS_PER_DAY, window: "1 d" },
};

/** Key for limits that apply to everyone together rather than per visitor. */
export const GLOBAL_KEY = "global";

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

export interface LimitResult {
  ok: boolean;
  /** Seconds until another request is allowed; 0 when allowed. */
  retryAfterS: number;
}

/** Checks a bucket for a key. Without Redis (local dev) nothing is limited. */
export async function check(bucket: Bucket, key: string): Promise<LimitResult> {
  const rl = getLimiter(bucket);
  if (!rl) return { ok: true, retryAfterS: 0 };
  const { success, reset } = await rl.limit(key);
  return { ok: success, retryAfterS: success ? 0 : Math.max(1, Math.ceil((reset - Date.now()) / 1000)) };
}

export async function allow(bucket: Bucket, ip: string): Promise<boolean> {
  return (await check(bucket, ip)).ok;
}

/** Per visitor first, then the overall daily cap, so one visitor cannot use up everyone's budget. */
export async function checkPlan(ip: string): Promise<LimitResult> {
  const perVisitor = await check("plan", ip);
  if (!perVisitor.ok) return perVisitor;
  return check("planDaily", GLOBAL_KEY);
}

/**
 * Takes `count` Place Details lookups from the overall daily budget for shared
 * links. Without Redis (local dev) nothing is limited.
 */
export async function allowShareLookups(count: number): Promise<boolean> {
  if (count <= 0) return true;
  const rl = getLimiter("shareLookupsDaily");
  if (!rl) return true;
  const { success } = await rl.limit(GLOBAL_KEY, { rate: count });
  return success;
}

/** Per visitor first, then the overall daily cap, like plans. */
export async function checkBookingRun(ip: string): Promise<LimitResult> {
  const perVisitor = await check("bookingRun", ip);
  if (!perVisitor.ok) return perVisitor;
  return check("bookingRunDaily", GLOBAL_KEY);
}

/** The AI_ENABLED kill switch: "false" turns planning off without a deploy. */
export function aiEnabled(raw: string | undefined): boolean {
  return raw?.trim().toLowerCase() !== "false";
}
