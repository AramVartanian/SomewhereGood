import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isFixtureMode } from "@/lib/env";
import { getPlace } from "@/lib/places/client";
import type { SavedPlaceInfo } from "@/lib/places/saved";
import { getFixturePlace } from "@/lib/plan/fixturePlaces";
import { allowPlaceLookups, check, clientIp } from "@/lib/ratelimit";
import { LookupBudgetUsedUp, placesFor } from "@/lib/share/load";

export const runtime = "nodejs";
export const maxDuration = 20;
export const preferredRegion = "fra1";

const MAX_BODY_BYTES = 16_384;
const MAX_IDS = 40;
const bodySchema = z.object({ ids: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,200}$/)).min(1).max(MAX_IDS) }).strict();
const NO_STORE = { "Cache-Control": "no-store" };

async function readIds(req: NextRequest): Promise<string[] | null> {
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed = bodySchema.safeParse(JSON.parse(text));
    return parsed.success ? [...new Set(parsed.data.ids)] : null;
  } catch {
    return null;
  }
}

/** Names and ratings for Your places. Google does not allow keeping them, so the browser keeps ids and asks here. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const ids = await readIds(req);
  if (!ids) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const ip = clientIp(req.headers);
  const limit = await check("savedPlaces", ip);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterS) } });
  try {
    const records = await placesFor(ids, isFixtureMode() ? getFixturePlace : getPlace, (count) => allowPlaceLookups(ip, count));
    const places = records.map(({ id, name, category, rating, ratingCount, googleMapsUri }): SavedPlaceInfo => ({ id, name, category, rating, ratingCount, googleMapsUri }));
    return NextResponse.json({ places }, { headers: NO_STORE });
  } catch (error: unknown) {
    if (error instanceof LookupBudgetUsedUp) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: NO_STORE });
    console.error("saved places failed", { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Places unavailable" }, { status: 502, headers: NO_STORE });
  }
}
