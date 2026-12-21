import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { suggestCities } from "@/lib/places/suggest";
import { MAX_CITY_LENGTH, MIN_CITY_LENGTH, stripCityText } from "@/lib/plan/cities";
import { checkCitySearch, clientIp } from "@/lib/ratelimit";

const bodySchema = z.object({
  query: z
    .string()
    .max(MAX_CITY_LENGTH)
    .transform((value) => stripCityText(value).trim())
    .pipe(z.string().min(MIN_CITY_LENGTH)),
});

/** City suggestions while the visitor types. A POST, so the text stays out of addresses and logs. */
export async function POST(req: NextRequest) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid search" }, { status: 400 });

  const limit = await checkCitySearch(clientIp(req.headers));
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterS) } });

  try {
    return NextResponse.json({ cities: await suggestCities(parsed.data.query) });
  } catch (error: unknown) {
    console.error("city suggestions failed", { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Suggestions unavailable" }, { status: 502 });
  }
}

/** Close to Zurich users. */
export const preferredRegion = "fra1";
