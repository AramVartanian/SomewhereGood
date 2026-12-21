import "server-only";
import { createHash } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { safeTimeZone } from "@/lib/plan/day";
import { kv } from "@/lib/redis";
import { CITY_FIELD_MASK, DETAILS_FIELD_MASK, LOCATION_FIELD_MASK, SEARCH_FIELD_MASK } from "./fieldMask";
import { searchResponseSchema, toPlaceRecord } from "./mapping";
import { PlacesError, type LatLng, type PlaceRecord, type PriceLevel, type ResolvedLocation } from "./types";

const SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
const REQUEST_TIMEOUT_MS = 8_000;
/** Google's terms only allow temporary caching of Places content. */
const SEARCH_CACHE_TTL_S = 60 * 60;
/** Lat/lng may be cached for up to 30 days. */
const LOCATION_CACHE_TTL_S = 30 * 24 * 60 * 60;
const DEFAULT_RADIUS_M = 4_000;
const MAX_RADIUS_M = 50_000;

export interface SearchParams {
  query: string;
  center: LatLng;
  radiusM: number;
  priceLevels: PriceLevel[] | null;
  openNow: boolean | null;
  maxResults: number;
}

async function postSearch(body: unknown, fieldMask: string): Promise<unknown[]> {
  const { GOOGLE_MAPS_SERVER_KEY } = serverEnv();
  const res = await fetch(SEARCH_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": GOOGLE_MAPS_SERVER_KEY,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    // Never echo Google's body to the client; it can contain request details.
    throw new PlacesError(`Places search failed with status ${res.status}`, res.status);
  }
  const json = searchResponseSchema.parse(await res.json());
  return json.places ?? [];
}

function cacheKey(prefix: string, value: unknown): string {
  return `${prefix}:${createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 32)}`;
}

export async function searchPlaces(params: SearchParams): Promise<PlaceRecord[]> {
  const body = {
    textQuery: params.query,
    pageSize: params.maxResults,
    languageCode: "en",
    locationBias: {
      circle: {
        center: { latitude: params.center.lat, longitude: params.center.lng },
        radius: Math.min(params.radiusM, MAX_RADIUS_M),
      },
    },
    ...(params.priceLevels?.length ? { priceLevels: params.priceLevels } : {}),
    ...(params.openNow ? { openNow: true } : {}),
  };

  const key = cacheKey("search", body);
  const cached = await kv().get<PlaceRecord[]>(key);
  if (cached) return cached;

  const raw = await postSearch(body, SEARCH_FIELD_MASK);
  const places = raw.map(toPlaceRecord).filter((p): p is PlaceRecord => p !== null);
  await kv().set(key, places, SEARCH_CACHE_TTL_S);
  return places;
}

/** Radius from a viewport: half the diagonal, clamped. */
function radiusFromViewport(low: LatLng, high: LatLng): number {
  const latM = (high.lat - low.lat) * 111_000;
  const lngM = (high.lng - low.lng) * 111_000 * Math.cos((((high.lat + low.lat) / 2) * Math.PI) / 180);
  const half = Math.sqrt(latM ** 2 + lngM ** 2) / 2;
  return Math.round(Math.min(Math.max(half, 1_500), 15_000));
}

interface RawLocation {
  location?: { latitude: number; longitude: number };
  viewport?: { low: { latitude: number; longitude: number }; high: { latitude: number; longitude: number } };
  formattedAddress?: string;
  types?: string[];
  timeZone?: { id?: string };
  addressComponents?: { shortText?: string; types?: string[] }[];
}

/** Switzerland and Liechtenstein. */
const CHF_COUNTRIES: ReadonlySet<string> = new Set(["CH", "LI"]);
/** Countries that are one city: Singapore, Monaco, Vatican City, Hong Kong, Macao. */
const CITY_STATES: ReadonlySet<string> = new Set(["SG", "MC", "VA", "HK", "MO"]);

/** Google place types that stand for a city, a part of one, or a region. */
const CITY_TYPES: ReadonlySet<string> = new Set([
  "locality",
  "postal_town",
  "sublocality",
  "neighborhood",
  "colloquial_area",
  "administrative_area_level_1",
  "administrative_area_level_2",
  "administrative_area_level_3",
]);

/** Two-letter country code, or null when Google gives none. */
function countryOf(place: RawLocation): string | null {
  return place.addressComponents?.find((part) => part.types?.includes("country"))?.shortText ?? null;
}

function isCity(place: RawLocation): boolean {
  if (!place.formattedAddress) return false;
  const types = place.types ?? [];
  return types.some((type) => CITY_TYPES.has(type)) || (types.includes("country") && CITY_STATES.has(countryOf(place) ?? ""));
}

/**
 * Finds the centre of a place. With cityOnly (a city the visitor typed) the result
 * must be one Google itself calls a city or region and must carry Google's own name,
 * so typed text that is not a place never becomes the plan's location.
 */
export async function resolveLocation(text: string, options: { cityOnly?: boolean } = {}): Promise<ResolvedLocation> {
  const cityOnly = options.cityOnly === true;
  const normalized = text.trim().toLowerCase();
  const key = cacheKey(cityOnly ? "city:v3" : "loc:v3", normalized);
  const cached = await kv().get<ResolvedLocation>(key);
  if (cached) return cached;

  const mask = cityOnly ? CITY_FIELD_MASK : LOCATION_FIELD_MASK;
  const raw = (await postSearch({ textQuery: text, pageSize: 1, languageCode: "en" }, mask)) as RawLocation[];
  const first = raw[0];
  if (!first?.location || (cityOnly && !isCity(first))) throw new PlacesError(`Could not find "${text}"`, 404);

  const center = { lat: first.location.latitude, lng: first.location.longitude };
  const radiusM = first.viewport
    ? radiusFromViewport(
        { lat: first.viewport.low.latitude, lng: first.viewport.low.longitude },
        { lat: first.viewport.high.latitude, lng: first.viewport.high.longitude },
      )
    : DEFAULT_RADIUS_M;

  const resolved: ResolvedLocation = {
    label: first.formattedAddress ?? text,
    center,
    radiusM,
    timeZone: safeTimeZone(first.timeZone?.id),
    inChf: CHF_COUNTRIES.has(countryOf(first) ?? ""),
  };
  await kv().set(key, resolved, LOCATION_CACHE_TTL_S);
  return resolved;
}

const DETAILS_URL = "https://places.googleapis.com/v1/places/";
const PLACE_ID = /^[A-Za-z0-9_-]{1,300}$/;
const NOT_FOUND = 404;

export function isValidPlaceId(id: string): boolean {
  return PLACE_ID.test(id);
}

/**
 * Place Details (New) for one id, mapped like a search result. Null when the
 * id is malformed, Google no longer knows the place, or it closed for good.
 */
export async function getPlace(placeId: string): Promise<PlaceRecord | null> {
  if (!isValidPlaceId(placeId)) return null;
  const { GOOGLE_MAPS_SERVER_KEY } = serverEnv();
  const url = new URL(`${DETAILS_URL}${placeId}`);
  url.searchParams.set("languageCode", "en");
  const res = await fetch(url, {
    headers: { "X-Goog-Api-Key": GOOGLE_MAPS_SERVER_KEY, "X-Goog-FieldMask": DETAILS_FIELD_MASK },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (res.status === NOT_FOUND) return null;
  if (!res.ok) throw new PlacesError(`Place details failed with status ${res.status}`, res.status);
  return toPlaceRecord(await res.json());
}

const PHOTO_NAME = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;

export function isValidPhotoName(name: string): boolean {
  return PHOTO_NAME.test(name);
}

/** Returns Google's short-lived photo URL without exposing the server key. */
/** Google's photo URLs are short-lived; keep them well under an hour. */
const PHOTO_CACHE_TTL_S = 50 * 60;

export async function photoUri(name: string, maxWidthPx: number): Promise<string> {
  if (!isValidPhotoName(name)) throw new PlacesError("Invalid photo name", 400);
  const cacheKey = `photo:v1:${maxWidthPx}:${name}`;
  const cached = await kv().get<string>(cacheKey);
  if (cached) return cached;
  const uri = await fetchPhotoUri(name, maxWidthPx);
  await kv().set(cacheKey, uri, PHOTO_CACHE_TTL_S);
  return uri;
}

async function fetchPhotoUri(name: string, maxWidthPx: number): Promise<string> {
  const { GOOGLE_MAPS_SERVER_KEY } = serverEnv();
  const url = new URL(`https://places.googleapis.com/v1/${name}/media`);
  url.searchParams.set("maxWidthPx", String(maxWidthPx));
  url.searchParams.set("skipHttpRedirect", "true");
  const res = await fetch(url, {
    headers: { "X-Goog-Api-Key": GOOGLE_MAPS_SERVER_KEY },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new PlacesError(`Photo lookup failed with status ${res.status}`, res.status);
  const json = (await res.json()) as { photoUri?: string };
  if (!json.photoUri) throw new PlacesError("Photo has no URI", 502);
  return json.photoUri;
}
