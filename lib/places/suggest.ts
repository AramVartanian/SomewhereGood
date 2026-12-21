import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { parseLocation, stripCityText, type CityOption } from "@/lib/plan/cities";
import { kv } from "@/lib/redis";
import { PlacesError } from "./types";

const AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete";
const REQUEST_TIMEOUT_MS = 4_000;
/** Google's terms only allow temporary caching of Places content. */
const CACHE_TTL_S = 60 * 60;

const responseSchema = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z
          .object({
            text: z.object({ text: z.string() }),
            structuredFormat: z.object({ mainText: z.object({ text: z.string() }), secondaryText: z.object({ text: z.string() }).optional() }),
          })
          .optional(),
      }),
    )
    .optional(),
});

type Prediction = NonNullable<NonNullable<z.infer<typeof responseSchema>["suggestions"]>[number]["placePrediction"]>;

/** Null when the name cannot be brought into the shape the planner accepts. */
function toOption({ text, structuredFormat }: Prediction): CityOption | null {
  const full = stripCityText(text.text).trim();
  const location = full ? parseLocation(full) : null;
  if (!location) return null;
  return { location, name: structuredFormat.mainText.text, detail: structuredFormat.secondaryText?.text ?? "" };
}

/** Cities Google knows that match what was typed so far. */
export async function suggestCities(query: string): Promise<CityOption[]> {
  const input = query.trim().toLowerCase();
  const key = `cities:v1:${createHash("sha256").update(input).digest("hex").slice(0, 32)}`;
  const cached = await kv().get<CityOption[]>(key);
  if (cached) return cached;

  const res = await fetch(AUTOCOMPLETE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": serverEnv().GOOGLE_MAPS_SERVER_KEY,
      "X-Goog-FieldMask": "suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
    },
    body: JSON.stringify({ input, includedPrimaryTypes: ["(cities)"], languageCode: "en" }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: "no-store",
  });
  // Never echo Google's body to the client; it can contain request details.
  if (!res.ok) throw new PlacesError(`City suggestions failed with status ${res.status}`, res.status);

  const { suggestions = [] } = responseSchema.parse(await res.json());
  const options = suggestions.flatMap(({ placePrediction }) => {
    const option = placePrediction ? toOption(placePrediction) : null;
    return option ? [option] : [];
  });
  await kv().set(key, options, CACHE_TTL_S);
  return options;
}
