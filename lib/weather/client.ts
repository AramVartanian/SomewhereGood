import "server-only";
import { serverEnv } from "@/lib/env";
import type { LatLng } from "@/lib/places/types";
import { kv } from "@/lib/redis";
import { parseForecastDays } from "./forecast";
import type { DayForecast } from "./types";

const DAYS_URL = "https://weather.googleapis.com/v1/forecast/days:lookup";
const FORECAST_DAYS = 7;
const REQUEST_TIMEOUT_MS = 4_000;
/** Keep it short, like the other Google data: the forecast changes during the day. */
const CACHE_TTL_S = 60 * 60;

/** About 1 km cells, so nearby plans share one lookup. */
function cacheKey(center: LatLng): string {
  return `weather:v1:${center.lat.toFixed(2)},${center.lng.toFixed(2)}`;
}

async function readCache(key: string): Promise<DayForecast[] | null> {
  try {
    return await kv().get<DayForecast[]>(key);
  } catch (error: unknown) {
    console.warn("weather cache read failed", { detail: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/**
 * Daily forecast for the coming week. Weather is a nice-to-have: any failure
 * returns an empty list and the plan goes ahead without it.
 */
export async function fetchForecast(center: LatLng): Promise<DayForecast[]> {
  const key = cacheKey(center);
  const cached = await readCache(key);
  if (cached) return cached;

  const params = new URLSearchParams({
    "location.latitude": String(center.lat),
    "location.longitude": String(center.lng),
    days: String(FORECAST_DAYS),
    pageSize: String(FORECAST_DAYS),
  });
  try {
    const res = await fetch(`${DAYS_URL}?${params}`, {
      headers: { "X-Goog-Api-Key": serverEnv().GOOGLE_MAPS_SERVER_KEY },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("weather lookup failed", { status: res.status });
      return [];
    }
    const days = parseForecastDays(await res.json());
    if (days.length > 0) {
      await kv()
        .set(key, days, CACHE_TTL_S)
        .catch((error: unknown) => console.warn("weather cache write failed", { detail: error instanceof Error ? error.message : String(error) }));
    }
    return days;
  } catch (error: unknown) {
    console.warn("weather lookup failed", { detail: error instanceof Error ? error.message : String(error) });
    return [];
  }
}
