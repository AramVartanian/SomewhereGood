import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { isLocalOnly } from "@/lib/env";
import { getRedis } from "@/lib/redis";

type Bucket =
  | "plan"
  | "planVisitorDaily"
  | "planDaily"
  | "admin"
  | "events"
  | "photo"
  | "photoDaily"
  | "booking"
  | "bookingRun"
  | "bookingRunDaily"
  | "share"
  | "shareView"
  | "shareLookupsDaily"
  | "savedPlan"
  | "savedPlaces"
  | "placeLookups"
  | "pdf"
  | "citySearch"
  | "citySearchDaily";

/*
 * A plan costs roughly USD 0.25 to 0.35 (model plus Google searches, routes and
 * weather), so the defaults keep a public site that runs on one person's budget
 * near USD 50 a day at most. PLAN_RATE_LIMIT_PER_HOUR and PLAN_DAILY_CAP override them.
 */
const DEFAULT_PLANS_PER_HOUR = 6;
/** One visitor's plans per day, so a single person cannot take most of the daily cap. */
const PLANS_PER_VISITOR_PER_DAY = 20;
const MAX_PLANS_PER_HOUR = 500;
const DEFAULT_PLANS_PER_DAY = 150;
const MAX_PLANS_PER_DAY = 20_000;
const CITY_SEARCHES_PER_HOUR = 120;
const CITY_SEARCHES_PER_DAY = 3000;
/** A plan looks up every place that takes bookings, so this allows about 15 plans. */
const DEFAULT_BOOKING_LOOKUPS_PER_HOUR = 90;
const MAX_BOOKING_LOOKUPS_PER_HOUR = 500;
const BOOKING_RUNS_PER_HOUR = 5;
const BOOKING_RUNS_PER_DAY = 100;
/** Place photos across all visitors: each uncached one is a billed Places call. */
const PHOTOS_PER_DAY = 3000;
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
  planVisitorDaily: { requests: PLANS_PER_VISITOR_PER_DAY, window: "1 d" },
  planDaily: { requests: plansPerDay(process.env.PLAN_DAILY_CAP), window: "1 d" },
  admin: { requests: 10, window: "15 m" },
  events: { requests: 120, window: "10 m" },
  photo: { requests: 300, window: "1 h" },
  photoDaily: { requests: PHOTOS_PER_DAY, window: "1 d" },
  booking: { requests: bookingLookupsPerHour(process.env.BOOKING_RATE_LIMIT_PER_HOUR), window: "1 h" },
  // A browser agent run costs many model turns, so it is limited like a plan and capped per day.
  bookingRun: { requests: BOOKING_RUNS_PER_HOUR, window: "1 h" },
  bookingRunDaily: { requests: BOOKING_RUNS_PER_DAY, window: "1 d" },
  // Making a link is cheap; opening one can cost Place Details calls, so both are bounded.
  share: { requests: 20, window: "1 h" },
  shareView: { requests: 60, window: "1 h" },
  shareLookupsDaily: { requests: SHARE_LOOKUPS_PER_DAY, window: "1 d" },
  // Opening a saved plan and looking for a finished run, every few seconds while it plans.
  savedPlan: { requests: 400, window: "1 h" },
  savedPlaces: { requests: 30, window: "1 h" },
  // Lookups one visitor can spend on Your places, so nobody empties the budget that opens everyone's plans.
  placeLookups: { requests: 120, window: "1 d" },
  pdf: { requests: 20, window: "1 h" },
  // One city search per pause in typing; the daily cap bounds what Google can charge for them.
  citySearch: { requests: CITY_SEARCHES_PER_HOUR, window: "1 h" },
  citySearchDaily: { requests: CITY_SEARCHES_PER_DAY, window: "1 d" },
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

/**
 * The visitor key for per-visitor limits. Relies on Vercel, which overwrites
 * x-forwarded-for with the real client address; behind another proxy the first
 * entry could be set by the client. IPv6 visitors are counted per /64, because
 * one connection usually owns a whole /64 and could rotate through it.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
  return ip.includes(":") ? ipv6Network(ip) : ip;
}

/** The /64 network of an IPv6 address, or the IPv4 address it carries (::ffff:1.2.3.4). */
export function ipv6Network(ip: string): string {
  const bare = ip
    .replace(/^\[|\](:\d+)?$/g, "")
    .split("%")[0]
    .toLowerCase();
  const mapped = bare.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  const [head, tail] = bare.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = bare.includes("::") ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return bare;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

export interface LimitResult {
  ok: boolean;
  /** Seconds until another request is allowed; 0 when allowed. */
  retryAfterS: number;
}

const FALLBACK_WINDOW_MS = 60 * 60 * 1000;
const MAX_FALLBACK_KEYS = 5_000;
const fallbackCounts = new Map<string, { count: number; reset: number }>();

/** While Redis is down each server counts for itself, so a plan still works and the limits still hold roughly. */
export function countHere(key: string, requests: number, now: number = Date.now()): { success: boolean; reset: number } {
  const hit = fallbackCounts.get(key);
  const current = hit && hit.reset > now ? hit : { count: 0, reset: now + FALLBACK_WINDOW_MS };
  if (fallbackCounts.size >= MAX_FALLBACK_KEYS) fallbackCounts.clear();
  fallbackCounts.set(key, { ...current, count: current.count + 1 });
  return { success: current.count < requests, reset: current.reset };
}

/**
 * Without Redis, local development is not limited. On a Vercel deployment a
 * missing store is a setup mistake, so the costly limits refuse instead of
 * letting every request through.
 */
const MUST_LIMIT = new Set<Bucket>([
  "plan",
  "planVisitorDaily",
  "planDaily",
  "admin",
  "photoDaily",
  "booking",
  "bookingRun",
  "bookingRunDaily",
  "shareLookupsDaily",
  "placeLookups",
  "citySearchDaily",
]);
const NO_STORE_RETRY_S = 60;

function allowedWithoutStore(bucket: Bucket): boolean {
  if (isLocalOnly() || !MUST_LIMIT.has(bucket)) return true;
  console.error("rate limit store missing on a deployment", { bucket });
  return false;
}

/** Daily buckets: the per-instance fallback counts per hour and per instance, so it cannot hold them. */
export function isSharedCap(bucket: Bucket): boolean {
  return LIMITS[bucket].window === "1 d";
}

/** Checks a bucket for a key. */
export async function check(bucket: Bucket, key: string): Promise<LimitResult> {
  const rl = getLimiter(bucket);
  if (!rl) return allowedWithoutStore(bucket) ? { ok: true, retryAfterS: 0 } : { ok: false, retryAfterS: NO_STORE_RETRY_S };
  let answer: { success: boolean; reset: number };
  try {
    answer = await rl.limit(key);
  } catch (error: unknown) {
    console.error("rate limit store failed", { bucket, detail: error instanceof Error ? error.message : String(error) });
    // A cap shared by everyone cannot be counted per server instance, so it refuses until the store is back.
    if (isSharedCap(bucket)) return { ok: false, retryAfterS: NO_STORE_RETRY_S };
    answer = countHere(`${bucket}:${key}`, LIMITS[bucket].requests);
  }
  const { success, reset } = answer;
  return { ok: success, retryAfterS: success ? 0 : Math.max(1, Math.ceil((reset - Date.now()) / 1000)) };
}

export async function allow(bucket: Bucket, ip: string): Promise<boolean> {
  return (await check(bucket, ip)).ok;
}

/** Per visitor first, then the overall daily cap, so one visitor cannot use up everyone's budget. */
export async function checkPlan(ip: string): Promise<LimitResult> {
  const perHour = await check("plan", ip);
  if (!perHour.ok) return perHour;
  const perDay = await check("planVisitorDaily", ip);
  if (!perDay.ok) return perDay;
  return check("planDaily", GLOBAL_KEY);
}

/**
 * Takes `count` Place Details lookups from the overall daily budget for shared
 * links. Without Redis (local dev) nothing is limited.
 */
export async function allowShareLookups(count: number): Promise<boolean> {
  return take("shareLookupsDaily", GLOBAL_KEY, count);
}

/** Lookups for Your places: from the visitor's own share first, then from the overall budget. */
export async function allowPlaceLookups(ip: string, count: number): Promise<boolean> {
  return (await take("placeLookups", ip, count)) && allowShareLookups(count);
}

async function take(bucket: Bucket, key: string, count: number): Promise<boolean> {
  if (count <= 0) return true;
  const rl = getLimiter(bucket);
  if (!rl) return allowedWithoutStore(bucket);
  try {
    return (await rl.limit(key, { rate: count })).success;
  } catch (error: unknown) {
    console.error("rate limit store failed", { bucket, detail: error instanceof Error ? error.message : String(error) });
    return false;
  }
}

/** City suggestions while typing: per visitor first, then the overall daily cap. */
export async function checkCitySearch(ip: string): Promise<LimitResult> {
  const perVisitor = await check("citySearch", ip);
  if (!perVisitor.ok) return perVisitor;
  return check("citySearchDaily", GLOBAL_KEY);
}

/** Photos: per visitor first, then the overall daily cap. */
export async function checkPhoto(ip: string): Promise<LimitResult> {
  const perVisitor = await check("photo", ip);
  if (!perVisitor.ok) return perVisitor;
  return check("photoDaily", GLOBAL_KEY);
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
