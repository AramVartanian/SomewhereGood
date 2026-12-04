import { NextResponse, type NextRequest } from "next/server";
import { emptyState, isValidRunId, mergeState, practiceKey, practicePostSchema, PRACTICE_STATE_TTL_S } from "@/lib/booking/practice/state";
import { readPracticeState } from "@/lib/booking/practice/stateStore";
import type { PracticeState } from "@/lib/booking/types";
import { practiceSitesEnabled } from "@/lib/env";
import { check, clientIp } from "@/lib/ratelimit";
import { kv } from "@/lib/redis";

const MAX_BODY_BYTES = 1_024;
const NO_INDEX = { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" };

function answer(body: unknown, status: number, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: { ...NO_INDEX, ...extra } });
}

/** Shared gate: off unless the practice sites are on, then the per-visitor limit. */
async function refuse(req: NextRequest): Promise<NextResponse | null> {
  if (!practiceSitesEnabled()) return answer({ error: "Not found" }, 404);
  const limit = await check("events", clientIp(req.headers));
  return limit.ok ? null : answer({ error: "Too many requests" }, 429, { "Retry-After": String(limit.retryAfterS) });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const refused = await refuse(req);
  if (refused) return refused;

  const runId = req.nextUrl.searchParams.get("run");
  if (!isValidRunId(runId)) return answer({ error: "Invalid run" }, 400);

  const state = await readPracticeState(runId);
  return state ? answer(state, 200) : answer({ error: "Not found" }, 404);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const refused = await refuse(req);
  if (refused) return refused;

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return answer({ error: "Too large" }, 413);

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return answer({ error: "Invalid JSON" }, 400);
  }
  const parsed = practicePostSchema.safeParse(json);
  if (!parsed.success) return answer({ error: "Invalid report" }, 400);

  const { runId, site, patch } = parsed.data;
  const now = Date.now();
  const key = practiceKey(runId);
  const stored = await kv().get<PracticeState>(key);
  // A run belongs to the site that first reported it.
  if (stored && stored.site !== site) return answer({ error: "Run belongs to another site" }, 409);

  const next = mergeState(stored ?? emptyState(runId, site, now), patch, now);
  await kv().set(key, next, PRACTICE_STATE_TTL_S);
  return answer(next, 200);
}

export const dynamic = "force-dynamic";
