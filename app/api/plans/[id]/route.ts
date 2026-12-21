import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { removeSearches } from "@/lib/plan/store";
import { isPlanId } from "@/lib/plans/id";
import { openVersion } from "@/lib/plans/open";
import { loadPrefs, loadRun, loadStoredPlan, removeStoredPlan, startRemoval, updatePrefs } from "@/lib/plans/store";
import type { OpenPlanResponse, PlanProblem, StoredPlan } from "@/lib/plans/types";
import { check, clientIp } from "@/lib/ratelimit";
import { forgetSearches } from "@/lib/searches";
import { removeSharesFor } from "@/lib/share/store";

export const runtime = "nodejs";
export const maxDuration = 20;
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const MAX_BODY_BYTES = 8_192;
const MAX_BOOKED = 40;
const prefsPatch = z
  .object({ kept: z.boolean(), booked: z.array(z.string().min(1).max(300)).max(MAX_BOOKED) })
  .partial()
  .strict()
  .refine((patch) => Object.keys(patch).length > 0);

type Context = { params: Promise<{ id: string }> };

const STATUS: Record<PlanProblem, number> = { missing: 404, limited: 429, bad_request: 400, unavailable: 500 };
const NO_STORE = { "Cache-Control": "no-store" };

function problem(reason: PlanProblem, retryAfterS = 0): NextResponse {
  const headers = retryAfterS > 0 ? { ...NO_STORE, "Retry-After": String(retryAfterS) } : NO_STORE;
  return NextResponse.json({ ok: false, reason }, { status: STATUS[reason], headers });
}

/** Checks the address and the visitor's limit, then runs the job; storage trouble becomes one plain answer. */
async function guarded(req: NextRequest, ctx: Context, job: (id: string) => Promise<NextResponse>): Promise<NextResponse> {
  const { id } = await ctx.params;
  if (!isPlanId(id)) return problem("missing");
  const limit = await check("savedPlan", clientIp(req.headers));
  if (!limit.ok) return problem("limited", limit.retryAfterS);
  try {
    return await job(id);
  } catch (error: unknown) {
    console.error("saved plan failed", { method: req.method, detail: error instanceof Error ? error.message : String(error) });
    return problem("unavailable");
  }
}

async function describe(id: string, stored: StoredPlan, wanted: string | null): Promise<NextResponse> {
  const asked = stored.versions.find((v) => v.searchId === wanted) ?? stored.versions.at(-1);
  const [prefs, run, opened] = await Promise.all([loadPrefs(id), loadRun(id), asked ? openVersion(stored, asked) : null]);
  if (opened && opened.status !== "ok") return problem(opened.status);
  const body: OpenPlanResponse = {
    ok: true,
    request: stored.request,
    ownWords: stored.ownWords,
    location: stored.location,
    context: stored.context,
    prefs,
    run,
    versions: stored.versions.map((v) => ({
      searchId: v.searchId,
      title: v.skeleton.title,
      dayName: v.skeleton.dayName,
      asked: v.asked,
      reply: v.reply,
      followUps: v.followUps,
      plan: v === asked && opened ? opened.search.plan : null,
    })),
  };
  return NextResponse.json(body, { headers: NO_STORE });
}

/** The plan with one version filled in: the one named by `v`, else the newest. */
export async function GET(req: NextRequest, ctx: Context): Promise<NextResponse> {
  return guarded(req, ctx, async (id) => {
    const stored = await loadStoredPlan(id);
    return stored ? describe(id, stored, req.nextUrl.searchParams.get("v")) : problem("missing");
  });
}

async function readPatch(req: NextRequest): Promise<z.infer<typeof prefsPatch> | null> {
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed = prefsPatch.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Saves or unsaves the plan, and which places the visitor booked. */
export async function PATCH(req: NextRequest, ctx: Context): Promise<NextResponse> {
  return guarded(req, ctx, async (id) => {
    const patch = await readPatch(req);
    if (!patch) return problem("bad_request");
    const prefs = await updatePrefs(id, patch);
    return prefs ? NextResponse.json({ ok: true, prefs }, { headers: NO_STORE }) : problem("missing");
  });
}

/** Removes the plan, its share links and its text in the log. Deleting it twice is fine. */
export async function DELETE(req: NextRequest, ctx: Context): Promise<NextResponse> {
  return guarded(req, ctx, async (id) => {
    const searchIds = await startRemoval(id);
    await Promise.all([removeSharesFor(searchIds), removeSearches(searchIds), forgetSearches(searchIds)]);
    // Last, so a failure above can be tried again with the plan still there.
    await removeStoredPlan(id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  });
}
