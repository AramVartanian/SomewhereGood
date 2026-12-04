import { z } from "zod";
import { distanceMetres } from "@/lib/geo";
import { safeHttpUrl } from "@/lib/net/safeUrl";
import { parsePriceRange } from "./priceRange";
import { PRICE_LEVELS, type LatLng, type OpeningPeriod, type PlaceRecord, type PlaceSummary, type PriceLevel } from "./types";

/** Shape of one place in a Text Search (New) response, limited to our mask. */
const rawPlaceSchema = z.object({
  id: z.string(),
  displayName: z.object({ text: z.string() }).optional(),
  shortFormattedAddress: z.string().optional(),
  location: z.object({ latitude: z.number(), longitude: z.number() }),
  googleMapsUri: z.string().optional(),
  primaryType: z.string().optional(),
  primaryTypeDisplayName: z.object({ text: z.string() }).optional(),
  photos: z
    .array(
      z.object({
        name: z.string(),
        authorAttributions: z.array(z.object({ displayName: z.string().optional(), uri: z.string().optional() })).optional(),
      }),
    )
    .optional(),
  businessStatus: z.string().optional(),
  rating: z.number().optional(),
  userRatingCount: z.number().optional(),
  priceLevel: z.string().optional(),
  /** Parsed separately by parsePriceRange so an odd shape never drops the place. */
  priceRange: z.unknown().optional(),
  regularOpeningHours: z
    .object({
      weekdayDescriptions: z.array(z.string()).optional(),
      periods: z
        .array(
          z.object({
            open: z.object({ day: z.number(), hour: z.number().default(0), minute: z.number().default(0) }),
            close: z.object({ day: z.number(), hour: z.number().default(0), minute: z.number().default(0) }).optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  websiteUri: z.string().optional(),
});

export const searchResponseSchema = z.object({ places: z.array(z.unknown()).optional() });

export type RawPlace = z.infer<typeof rawPlaceSchema>;

function toPriceLevel(value: string | undefined): PriceLevel | null {
  return PRICE_LEVELS.find((p) => p === value) ?? null;
}

/** A Google Maps link built from the place id, for a place whose own maps link is missing or not a web link. */
function mapsLinkFor(id: string, name: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(id)}`;
}

/** Parses one raw place. Returns null for anything malformed or permanently closed. */
export function toPlaceRecord(raw: unknown): PlaceRecord | null {
  const parsed = rawPlaceSchema.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  if (p.businessStatus === "CLOSED_PERMANENTLY" || !p.displayName?.text) return null;

  const firstPhoto = p.photos?.[0];
  return {
    id: p.id,
    name: p.displayName.text,
    address: p.shortFormattedAddress ?? "",
    location: { lat: p.location.latitude, lng: p.location.longitude },
    rating: p.rating ?? null,
    ratingCount: p.userRatingCount ?? null,
    priceLevel: toPriceLevel(p.priceLevel),
    priceRange: parsePriceRange(p.priceRange),
    primaryType: p.primaryType ?? null,
    category: p.primaryTypeDisplayName?.text ?? null,
    googleMapsUri: safeHttpUrl(p.googleMapsUri) ?? mapsLinkFor(p.id, p.displayName.text),
    websiteUri: safeHttpUrl(p.websiteUri),
    photo: firstPhoto
      ? {
          name: firstPhoto.name,
          authors: (firstPhoto.authorAttributions ?? [])
            .filter((a) => a.displayName)
            .map((a) => ({ name: a.displayName as string, uri: safeHttpUrl(a.uri) })),
        }
      : null,
    weekdayHours: p.regularOpeningHours?.weekdayDescriptions ?? null,
    periods: p.regularOpeningHours?.periods?.map((period) => ({ open: period.open, close: period.close ?? null })) ?? null,
    businessStatus: p.businessStatus ?? null,
  };
}

const PRICE_LABEL: Record<PriceLevel, string> = {
  PRICE_LEVEL_FREE: "Free",
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

export function priceLabel(level: PriceLevel | null): string | null {
  return level ? PRICE_LABEL[level] : null;
}

/** Google's price level as a number: 0 free to 4 very expensive; null when Google has none. */
export function priceLevelNumber(level: PriceLevel | null): number | null {
  return level ? PRICE_LEVELS.indexOf(level) : null;
}

/**
 * Google returns weekday descriptions Monday first. JS getDay() is Sunday = 0.
 * Returns the hours part only ("9:00 AM – 5:00 PM", or "Closed").
 */
export function hoursForDay(weekdayHours: string[] | null, jsDay: number): string | null {
  if (!weekdayHours || weekdayHours.length !== 7) return null;
  const line = weekdayHours[(jsDay + 6) % 7];
  const colon = line.indexOf(": ");
  return colon === -1 ? line : line.slice(colon + 2);
}

export function toSummary(place: PlaceRecord, center: LatLng, plannedJsDay: number): PlaceSummary {
  return {
    id: place.id,
    name: place.name,
    area: place.address,
    lat: Number(place.location.lat.toFixed(5)),
    lng: Number(place.location.lng.toFixed(5)),
    rating: place.rating,
    ratingCount: place.ratingCount,
    price: priceLabel(place.priceLevel),
    category: place.category,
    hoursOnPlannedDay: hoursForDay(place.weekdayHours, plannedJsDay),
    distanceFromCenterM: distanceMetres(center, place.location),
  };
}

const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export interface OpenWindow {
  open: boolean;
  /** 24h close time when open; null means open around the clock. */
  until: string | null;
  /** 24h time it opens next when closed (same or a later day). */
  opensAt: string | null;
}

function clock(totalMinutes: number): string {
  const m = ((totalMinutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * The one opening window that matters for a planned time: "open until 22:30"
 * or "closed, opens 18:00". Handles overnight periods (Fri 22:00 to Sat 04:00)
 * and 24/7 places. Returns null without periods or with a time that is not HH:MM.
 */
export function openWindowAt(periods: OpeningPeriod[] | null | undefined, jsDay: number, time: string): OpenWindow | null {
  const match = CLOCK.exec(time.trim());
  if (!periods || periods.length === 0 || !match) return null;
  const t = jsDay * MINUTES_PER_DAY + Number(match[1]) * 60 + Number(match[2]);

  const spans = periods.map(({ open, close }) => {
    const start = open.day * MINUTES_PER_DAY + open.hour * 60 + open.minute;
    if (!close) return { start, end: null as number | null };
    let end = close.day * MINUTES_PER_DAY + close.hour * 60 + close.minute;
    if (end <= start) end += MINUTES_PER_WEEK;
    return { start, end };
  });

  for (const { start, end } of spans) {
    if (end === null) return { open: true, until: null, opensAt: null };
    for (const at of [t, t + MINUTES_PER_WEEK]) if (at >= start && at < end) return { open: true, until: clock(end), opensAt: null };
  }
  const next = spans
    .map(({ start }) => (start - t + MINUTES_PER_WEEK) % MINUTES_PER_WEEK)
    .reduce((min, d) => Math.min(min, d), MINUTES_PER_WEEK);
  return { open: false, until: null, opensAt: next < MINUTES_PER_WEEK ? clock(t + next) : null };
}

/** Whether a place is open at a given weekday (0 = Sunday) and 24h time; null when unknown. */
export function isOpenAt(periods: OpeningPeriod[] | null | undefined, jsDay: number, time: string): boolean | null {
  return openWindowAt(periods, jsDay, time)?.open ?? null;
}
