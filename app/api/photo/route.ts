import { NextResponse, type NextRequest } from "next/server";
import { isValidPhotoName, photoUri } from "@/lib/places/client";
import { PlacesError } from "@/lib/places/types";
import { checkPhoto, clientIp } from "@/lib/ratelimit";

const ALLOWED_WIDTHS = [400, 800] as const;

export async function GET(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name") ?? "";
  const width = Number(req.nextUrl.searchParams.get("w") ?? 800);
  if (!isValidPhotoName(name) || !ALLOWED_WIDTHS.includes(width as (typeof ALLOWED_WIDTHS)[number])) {
    return NextResponse.json({ error: "Invalid photo request" }, { status: 400 });
  }
  // Each uncached photo costs a Places call: limited per visitor and across everyone per day.
  const limit = await checkPhoto(clientIp(req.headers));
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterS) } });
  try {
    const uri = await photoUri(name, width);
    return NextResponse.redirect(uri, {
      status: 302,
      headers: { "Cache-Control": "private, max-age=3600" },
    });
  } catch (error: unknown) {
    const status = error instanceof PlacesError ? error.status : 500;
    console.error("photo route failed", { name, status });
    return NextResponse.json({ error: "Photo unavailable" }, { status: status === 404 ? 404 : 502 });
  }
}

/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";
