import { useEffect, useState } from "react";
import { z } from "zod";
import { MIN_CITY_LENGTH, type CityOption } from "@/lib/plan/cities";

/** Wait for a pause in typing before asking. */
const PAUSE_MS = 220;

const responseSchema = z.object({ cities: z.array(z.object({ location: z.string(), name: z.string(), detail: z.string() })) });

interface Suggestions {
  /** The text these belong to. */
  query: string;
  cities: CityOption[];
  hasFailed: boolean;
}

const NONE: Suggestions = { query: "", cities: [], hasFailed: false };

async function fetchCities(query: string, signal: AbortSignal): Promise<CityOption[]> {
  const res = await fetch("/api/cities", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
    signal,
  });
  if (!res.ok) throw new Error(`City suggestions answered ${res.status}`);
  return responseSchema.parse(await res.json()).cities;
}

/** Cities from Google for the typed text. A failed lookup is reported, so the typed name can still be used. */
export function useCitySuggestions(text: string): { cities: CityOption[]; isLoading: boolean; hasFailed: boolean } {
  const [result, setResult] = useState<Suggestions>(NONE);
  const query = text.trim();
  const isSearchable = query.length >= MIN_CITY_LENGTH;

  useEffect(() => {
    if (!isSearchable) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      fetchCities(query, abort.signal).then(
        (cities) => setResult({ query, cities, hasFailed: false }),
        () => {
          if (!abort.signal.aborted) setResult({ query, cities: [], hasFailed: true });
        },
      );
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, isSearchable]);

  if (!isSearchable) return { cities: [], isLoading: false, hasFailed: false };
  const isCurrent = result.query === query;
  // While the next answer is on its way, keep the ones that still fit, so the list does not blink.
  const cities = isCurrent ? result.cities : result.cities.filter((city) => city.name.toLowerCase().startsWith(query.toLowerCase()));
  return { cities, isLoading: !isCurrent, hasFailed: isCurrent && result.hasFailed };
}
