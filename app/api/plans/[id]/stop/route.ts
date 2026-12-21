import { NextResponse, type NextRequest } from "next/server";
import { isPlanId } from "@/lib/plans/id";
import { requestStop } from "@/lib/plans/store";
import { check, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const NO_STORE = { "Cache-Control": "no-store" };

/** Asks the update that is running on this plan to stop. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await ctx.params;
  if (!isPlanId(id)) return NextResponse.json({ ok: false }, { status: 404, headers: NO_STORE });
  const limit = await check("savedPlan", clientIp(req.headers));
  if (!limit.ok) return NextResponse.json({ ok: false }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(limit.retryAfterS) } });
  try {
    return NextResponse.json({ ok: await requestStop(id) }, { headers: NO_STORE });
  } catch (error: unknown) {
    console.error("stop failed", { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}
