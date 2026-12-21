import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { walkingMinutes } from "@/lib/geo";
import type { LatLng } from "@/lib/places/types";
import { DEFAULT_TIME_ZONE } from "@/lib/plan/day";
import { kv } from "@/lib/redis";
import type { RouteLeg, RouteSegment, SegmentMode } from "./types";

const ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
const REQUEST_TIMEOUT_MS = 6_000;
/** Google's terms only allow temporary caching. */
const CACHE_TTL_S = 60 * 60;
/** Up to this many minutes on foot we suggest walking instead of transit. */
export const MAX_WALK_LEG_MINUTES = 20;

/** Essentials SKU fields only (no traffic-aware routing). */
const FIELD_MASK = [
  "routes.duration",
  "routes.legs.steps.travelMode",
  "routes.legs.steps.staticDuration",
  "routes.legs.steps.polyline.encodedPolyline",
  "routes.legs.steps.transitDetails.stopCount",
  "routes.legs.steps.transitDetails.stopDetails.departureStop.name",
  "routes.legs.steps.transitDetails.stopDetails.arrivalStop.name",
  "routes.legs.steps.transitDetails.transitLine.nameShort",
  "routes.legs.steps.transitDetails.transitLine.name",
  "routes.legs.steps.transitDetails.transitLine.color",
  "routes.legs.steps.transitDetails.transitLine.vehicle.type",
].join(",");

const stepSchema = z.object({
  travelMode: z.string().optional(),
  staticDuration: z.string().optional(),
  polyline: z.object({ encodedPolyline: z.string() }).optional(),
  transitDetails: z
    .object({
      stopCount: z.number().optional(),
      stopDetails: z
        .object({ departureStop: z.object({ name: z.string() }).optional(), arrivalStop: z.object({ name: z.string() }).optional() })
        .optional(),
      transitLine: z
        .object({ nameShort: z.string().optional(), name: z.string().optional(), color: z.string().optional(), vehicle: z.object({ type: z.string() }).optional() })
        .optional(),
    })
    .optional(),
});

const responseSchema = z.object({
  routes: z.array(z.object({ duration: z.string().optional(), legs: z.array(z.object({ steps: z.array(stepSchema).optional() })).optional() })).optional(),
});

type Step = z.infer<typeof stepSchema>;

function seconds(duration: string | undefined): number {
  const n = Number.parseFloat((duration ?? "0").replace("s", ""));
  return Number.isFinite(n) ? n : 0;
}

const VEHICLE_MODE: Record<string, SegmentMode> = {
  TRAM: "tram",
  LIGHT_RAIL: "tram",
  BUS: "bus",
  INTERCITY_BUS: "bus",
  TROLLEYBUS: "bus",
  RAIL: "train",
  HEAVY_RAIL: "train",
  COMMUTER_TRAIN: "train",
  HIGH_SPEED_TRAIN: "train",
  LONG_DISTANCE_TRAIN: "train",
  SUBWAY: "train",
  METRO_RAIL: "train",
  MONORAIL: "train",
  FERRY: "boat",
  CABLE_CAR: "cable",
  GONDOLA_LIFT: "cable",
  FUNICULAR: "cable",
};

function stepToSegment(step: Step): RouteSegment {
  const minutes = Math.max(1, Math.round(seconds(step.staticDuration) / 60));
  const path = step.polyline?.encodedPolyline ? [step.polyline.encodedPolyline] : [];
  const transit = step.transitDetails;
  if (step.travelMode !== "TRANSIT" || !transit) {
    return { mode: "walk", minutes, paths: path, line: null, color: null, fromStop: null, toStop: null, stops: null };
  }
  const line = transit.transitLine;
  return {
    mode: VEHICLE_MODE[line?.vehicle?.type ?? ""] ?? "transit",
    minutes,
    paths: path,
    line: line?.nameShort ?? line?.name ?? null,
    color: line?.color ?? null,
    fromStop: transit.stopDetails?.departureStop?.name ?? null,
    toStop: transit.stopDetails?.arrivalStop?.name ?? null,
    stops: transit.stopCount ?? null,
  };
}

/** Google returns many small walking steps; merge consecutive ones into one segment. */
export function mergeSegments(segments: RouteSegment[]): RouteSegment[] {
  return segments.reduce<RouteSegment[]>((acc, s) => {
    const last = acc.at(-1);
    if (last && last.mode === "walk" && s.mode === "walk") {
      return [...acc.slice(0, -1), { ...last, minutes: last.minutes + s.minutes, paths: [...last.paths, ...s.paths] }];
    }
    return [...acc, s];
  }, []);
}

export function fallbackLeg(fromPlaceId: string, toPlaceId: string, from: LatLng, to: LatLng): RouteLeg {
  const minutes = walkingMinutes(from, to);
  return {
    fromPlaceId,
    toPlaceId,
    mode: "walk",
    minutes,
    segments: [{ mode: "walk", minutes, paths: [], line: null, color: null, fromStop: null, toStop: null, stops: null }],
    estimated: true,
  };
}

export interface LegRequest {
  fromPlaceId: string;
  toPlaceId: string;
  from: LatLng;
  to: LatLng;
  /** ISO time for transit timetables, or null for "now". */
  departureTime: string | null;
}

async function fetchRoute(req: LegRequest, travelMode: "WALK" | "TRANSIT"): Promise<RouteLeg | null> {
  const body = {
    origin: { location: { latLng: { latitude: req.from.lat, longitude: req.from.lng } } },
    destination: { location: { latLng: { latitude: req.to.lat, longitude: req.to.lng } } },
    travelMode,
    languageCode: "en",
    ...(travelMode === "TRANSIT" && req.departureTime ? { departureTime: req.departureTime } : {}),
  };
  const res = await fetch(ROUTES_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": serverEnv().GOOGLE_MAPS_SERVER_KEY, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Routes request failed with status ${res.status}`);
  const route = responseSchema.parse(await res.json()).routes?.[0];
  const steps = route?.legs?.flatMap((l) => l.steps ?? []) ?? [];
  if (!route || steps.length === 0) return null;

  const minutes = Math.max(1, Math.round(seconds(route.duration) / 60));
  const merged = mergeSegments(steps.map(stepToSegment));
  const hasTransit = merged.some((s) => s.mode !== "walk");
  return {
    fromPlaceId: req.fromPlaceId,
    toPlaceId: req.toPlaceId,
    mode: hasTransit ? "transit" : "walk",
    minutes,
    // Summed, rounded step times drift from the total; a pure walk shows the total everywhere.
    segments: hasTransit ? merged : [{ ...merged[0], minutes }],
    estimated: false,
  };
}

/**
 * Walking when it is a short walk, otherwise public transport. Never throws:
 * on any failure the straight-line estimate is returned.
 */
export async function computeLeg(req: LegRequest): Promise<RouteLeg> {
  const fallback = fallbackLeg(req.fromPlaceId, req.toPlaceId, req.from, req.to);
  const key = `route:${createHash("sha256").update(JSON.stringify(req)).digest("hex").slice(0, 32)}`;
  try {
    const cached = await kv().get<RouteLeg>(key);
    if (cached) return cached;
    const mode = fallback.minutes <= MAX_WALK_LEG_MINUTES ? "WALK" : "TRANSIT";
    // Transit can come back empty late at night; walking is then the honest answer.
    const leg = (await fetchRoute(req, mode)) ?? (mode === "TRANSIT" ? await fetchRoute(req, "WALK") : null) ?? fallback;
    await kv().set(key, leg, CACHE_TTL_S);
    return leg;
  } catch (error: unknown) {
    console.error("route failed, using estimate", { detail: error instanceof Error ? error.message : String(error) });
    return fallback;
  }
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function zoneOffset(date: Date, timeZone: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value;
  const match = part?.match(/GMT([+-]\d{2}:\d{2})/);
  return match ? match[1] : "+00:00";
}

/** Next occurrence of a weekday + HH:MM on the city's clock, as ISO, for transit timetables. Null if it cannot be built. */
export function departureFor(dayName: string, time: string, now: Date, timeZone: string = DEFAULT_TIME_ZONE): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  const target = WEEKDAYS.indexOf(dayName);
  if (!match || target < 0) return null;

  const todayName = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "long" }).format(now);
  let daysAhead = (target - WEEKDAYS.indexOf(todayName) + 7) % 7;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const day = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(day);
    const local = `${ymd}T${match[1].padStart(2, "0")}:${match[2]}:00${zoneOffset(day, timeZone)}`;
    const when = new Date(local);
    if (!Number.isNaN(when.getTime()) && when.getTime() > now.getTime()) return when.toISOString();
    daysAhead += 7;
  }
  return null;
}
