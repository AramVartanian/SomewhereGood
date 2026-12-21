import { NextResponse, type NextRequest } from "next/server";
import { pdfContent } from "@/lib/pdf/content";
import { renderPlanPdf } from "@/lib/pdf/document";
import { pdfFileName } from "@/lib/plans/client";
import { isPlanId } from "@/lib/plans/id";
import { openVersion } from "@/lib/plans/open";
import { loadPrefs, loadStoredPlan } from "@/lib/plans/store";
import { check, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 30;
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const NO_STORE = { "Cache-Control": "no-store" };

function refuse(status: number, retryAfterS = 0): NextResponse {
  return NextResponse.json({ ok: false }, { status, headers: retryAfterS > 0 ? { ...NO_STORE, "Retry-After": String(retryAfterS) } : NO_STORE });
}

/** One version of the plan as a PDF file: the one named by `v`, else the newest. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  if (!isPlanId(id)) return refuse(404);
  const limit = await check("pdf", clientIp(req.headers));
  if (!limit.ok) return refuse(429, limit.retryAfterS);
  try {
    const stored = await loadStoredPlan(id);
    const wanted = req.nextUrl.searchParams.get("v");
    const version = wanted ? stored?.versions.find((v) => v.searchId === wanted) : stored?.versions.at(-1);
    if (!stored || !version) return refuse(404);
    const [opened, prefs] = await Promise.all([openVersion(stored, version), loadPrefs(id)]);
    if (opened.status !== "ok") return refuse(opened.status === "limited" ? 429 : 404);
    const file = await renderPlanPdf(pdfContent(opened.search.plan, prefs.booked));
    return new Response(new Uint8Array(file), {
      headers: { ...NO_STORE, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdfFileName(opened.search.plan.title)}"` },
    });
  } catch (error: unknown) {
    console.error("plan pdf failed", { detail: error instanceof Error ? error.message : String(error) });
    return refuse(500);
  }
}
