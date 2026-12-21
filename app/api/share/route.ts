import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isPlanId } from "@/lib/plans/id";
import { findSearch } from "@/lib/plans/open";
import { check, clientIp } from "@/lib/ratelimit";
import { sharePath } from "@/lib/share/id";
import { toSkeleton } from "@/lib/share/skeleton";
import { loadShare, saveShare, shareIdForSearch } from "@/lib/share/store";
import type { ShareResponse } from "@/lib/share/types";

export const runtime = "nodejs";
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const MAX_BODY_BYTES = 256;
const requestSchema = z.object({ searchId: z.string().uuid(), planId: z.string().refine(isPlanId).optional() }).strict();

function reply(body: ShareResponse, status = 200, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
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

/** Sharing is idempotent per search: the same plan keeps the link it got first, while that link lives. */
async function existingShare(searchId: string): Promise<string | null> {
  const id = await shareIdForSearch(searchId);
  return id && (await loadShare(id)) ? id : null;
}

/** Makes a share link for a saved plan. Only our own text and place ids are stored. */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const body = await readBody(req);
  if (!body) return reply({ ok: false, reason: "bad_request" }, 400);

  const limit = await check("share", clientIp(req.headers));
  if (!limit.ok) return reply({ ok: false, reason: "rate_limited" }, 429, { "Retry-After": String(limit.retryAfterS) });

  try {
    const search = await findSearch(body.searchId, body.planId);
    if (!search) return reply({ ok: false, reason: "expired" }, 404);
    const id = (await existingShare(body.searchId)) ?? (await saveShare(toSkeleton(search.plan), body.searchId));
    return reply({ ok: true, id, path: sharePath(id) });
  } catch (error: unknown) {
    console.error("share failed", { detail: error instanceof Error ? error.message : String(error) });
    return reply({ ok: false, reason: "unavailable" }, 500);
  }
}
