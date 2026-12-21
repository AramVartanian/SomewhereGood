import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { reserveWishSchema, buildBookingLink } from "@/lib/booking/deeplink";
import { detectBooking } from "@/lib/booking/detect";
import type { BookingDetectResponse, BookingDetection } from "@/lib/booking/types";
import { isPlanId } from "@/lib/plans/id";
import { findSearch } from "@/lib/plans/open";
import { check, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 20;
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const MAX_BODY_BYTES = 1_024;
const MAX_PLACE_ID_LENGTH = 200;

const requestSchema = reserveWishSchema.extend({
  searchId: z.string().uuid(),
  planId: z.string().refine(isPlanId).optional(),
  placeId: z.string().min(1).max(MAX_PLACE_ID_LENGTH),
});

const NO_BOOKING: BookingDetection = { provider: "none", bookingUrl: null, contactHref: null };

function reply(body: BookingDetectResponse, status = 200, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function detail(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function readBody(req: NextRequest): Promise<z.infer<typeof requestSchema> | null> {
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed = requestSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const body = await readBody(req);
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const limit = await check("booking", clientIp(req.headers));
  if (!limit.ok) return reply({ status: "rate_limited", link: null }, 429, { "Retry-After": String(limit.retryAfterS) });

  const { searchId, planId, placeId, ...wish } = body;
  try {
    // The website address comes from the saved search on the server, never from the request.
    const search = await findSearch(searchId, planId);
    const place = search?.places.find((record) => record.id === placeId);
    if (!place) return reply({ status: "expired", link: null });
    if (!place.websiteUri) return reply({ status: "ok", link: buildBookingLink(NO_BOOKING, wish) });

    const detection = await detectBooking({ placeId, websiteUri: place.websiteUri });
    if (!detection) return reply({ status: "unavailable", link: null });
    return reply({ status: "ok", link: buildBookingLink(detection, wish, place.websiteUri) });
  } catch (error: unknown) {
    console.error("booking detect failed", { detail: detail(error) });
    return reply({ status: "unavailable", link: null }, 500);
  }
}
