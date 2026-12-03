import "server-only";
import { z } from "zod";
import { candidateLinks, detectProvider } from "@/lib/booking/providers";
import { BOOKING_PROVIDERS, type BookingDetection, type BookingProvider } from "@/lib/booking/types";
import { safeFetch, type SafeFetchResult } from "@/lib/net/safeFetch";
import { kv, type KeyValueStore } from "@/lib/redis";

/**
 * Reads a restaurant's website and works out how it takes bookings.
 * The homepage is read first; when it shows no booking system, up to two
 * pages that look like the reservation page get a second look.
 */

const TOTAL_BUDGET_MS = 12_000;
/** Not worth starting another page read with less time than this left. */
const MIN_FETCH_MS = 500;
const DAY_S = 24 * 60 * 60;
const DETECTION_TTL_S = 7 * DAY_S;
/** A site that could not be read, or not read in full, is tried again sooner than one that was. */
const UNREACHABLE_TTL_S = 60 * 60;
const CACHE_VERSION = 1;
const MAX_PLACE_ID_LENGTH = 200;

const detectionSchema = z.object({
  provider: z.enum(BOOKING_PROVIDERS),
  bookingUrl: z.string().nullable(),
  contactHref: z.string().nullable(),
});

const cachedSchema = z.object({
  version: z.literal(CACHE_VERSION),
  /** null: the website could not be read. */
  detection: detectionSchema.nullable(),
});
type Cached = z.infer<typeof cachedSchema>;

export interface DetectDeps {
  fetchPage: (url: string, opts: { timeoutMs: number }) => Promise<SafeFetchResult>;
  store: Pick<KeyValueStore, "get" | "set">;
  now: () => number;
}

export interface DetectTarget {
  placeId: string;
  /** The restaurant's website from the server-side place record, never from a request. */
  websiteUri: string;
}

function defaultDeps(): DetectDeps {
  return { fetchPage: (url, opts) => safeFetch(url, opts), store: kv(), now: Date.now };
}

function detail(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function cacheKey(placeId: string): string {
  return `booking:detect:${placeId.slice(0, MAX_PLACE_ID_LENGTH)}`;
}

async function readCache(target: DetectTarget, store: DetectDeps["store"]): Promise<Cached | null> {
  try {
    const parsed = cachedSchema.safeParse(await store.get<unknown>(cacheKey(target.placeId)));
    return parsed.success ? parsed.data : null;
  } catch (error: unknown) {
    console.error("booking detection cache read failed", { detail: detail(error) });
    return null;
  }
}

/** What reading a site gave, and whether every page we meant to read was read. */
interface SiteReading {
  detection: BookingDetection;
  isComplete: boolean;
}

/**
 * A booking system that was found stays found for a week. "Nothing" or "contact
 * only" is kept that long only when every page was read: a reservation page that
 * timed out may be the one that holds the booking system.
 */
function ttlFor(reading: SiteReading | null): number {
  if (!reading) return UNREACHABLE_TTL_S;
  return reading.isComplete || hasBookingSystem(reading.detection) ? DETECTION_TTL_S : UNREACHABLE_TTL_S;
}

async function writeCache(target: DetectTarget, reading: SiteReading | null, store: DetectDeps["store"]): Promise<void> {
  const value: Cached = { version: CACHE_VERSION, detection: reading?.detection ?? null };
  try {
    await store.set(cacheKey(target.placeId), value, ttlFor(reading));
  } catch (error: unknown) {
    console.error("booking detection cache write failed", { detail: detail(error) });
  }
}

/** Lower is better: a booking system beats contact details, which beat nothing. */
function rank(provider: BookingProvider): number {
  return BOOKING_PROVIDERS.indexOf(provider);
}

function hasBookingSystem(detection: BookingDetection): boolean {
  return detection.provider !== "none" && detection.provider !== "contact";
}

async function readPage(url: string, deadline: number, deps: DetectDeps): Promise<{ url: string; html: string } | null> {
  const remaining = deadline - deps.now();
  if (remaining < MIN_FETCH_MS) return null;
  try {
    const page = await deps.fetchPage(url, { timeoutMs: remaining });
    return page.ok ? { url: page.url, html: page.html } : null;
  } catch (error: unknown) {
    console.error("booking page read failed", { detail: detail(error) });
    return null;
  }
}

/**
 * Google often lists a restaurant's website with an http address. Pages are only
 * ever read over https, so the same address is asked for securely instead.
 */
export function secureAddress(websiteUri: string): string {
  try {
    const url = new URL(websiteUri);
    if (url.protocol !== "http:") return websiteUri;
    url.protocol = "https:";
    return url.toString();
  } catch {
    return websiteUri;
  }
}

async function readSite(websiteUri: string, deps: DetectDeps): Promise<SiteReading | null> {
  const deadline = deps.now() + TOTAL_BUDGET_MS;
  const home = await readPage(secureAddress(websiteUri), deadline, deps);
  if (!home) return null;
  const first = detectProvider(home.html, home.url);
  if (hasBookingSystem(first)) return { detection: first, isComplete: true };

  const pages = await Promise.all(candidateLinks(home.html, home.url).map((link) => readPage(link, deadline, deps)));
  const found = pages.flatMap((page) => (page ? [detectProvider(page.html, page.url)] : []));
  const detection = found.reduce((best, next) => (rank(next.provider) < rank(best.provider) ? next : best), first);
  return { detection, isComplete: pages.every((page) => page !== null) };
}

/**
 * The booking system behind a restaurant's website, or null when the website
 * could not be read. Results are kept per place for a week, including "none"
 * when the site was read in full, so a site is not read again on every visit.
 */
export async function detectBooking(target: DetectTarget, deps: DetectDeps = defaultDeps()): Promise<BookingDetection | null> {
  const cached = await readCache(target, deps.store);
  if (cached) return cached.detection;
  const reading = await readSite(target.websiteUri, deps);
  await writeCache(target, reading, deps.store);
  return reading?.detection ?? null;
}
