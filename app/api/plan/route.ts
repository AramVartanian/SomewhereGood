import { randomUUID } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { anthropicTurn } from "@/lib/agent/model";
import { PlanFailure, runPlan, type PlanResult } from "@/lib/agent/loop";
import { withUnmetNote } from "@/lib/agent/unmet";
import { isFixtureMode } from "@/lib/env";
import { replayFixture } from "@/lib/plan/fixture";
import { addLegs, routeStops } from "@/lib/plan/legs";
import { computeLeg, departureFor } from "@/lib/routes/client";
import { fetchForecast } from "@/lib/weather/client";
import { resolveLocation, searchPlaces } from "@/lib/places/client";
import { aiEnabled, checkPlan, clientIp } from "@/lib/ratelimit";
import { planRequestSchema, type ValidPlanRequest } from "@/lib/plan/request";
import { withTypedContext } from "@/lib/plan/typedContext";
import { loadSearch, saveSearch } from "@/lib/plan/store";
import { recordSearch } from "@/lib/searches";
import { sessionIdFrom } from "@/lib/session";
import { encodeEvent } from "@/lib/sse";
import { ERROR_MESSAGES, type PlanErrorCode, type PlanEvent } from "@/lib/plan/types";

export const runtime = "nodejs";
export const maxDuration = 60;
/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";

const PLAN_TIMEOUT_MS = 45_000;
/** Keeps quiet streams alive through proxies and mobile networks. */
const HEARTBEAT_MS = 4_000;
const HEARTBEAT = ": ping\n\n";

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

function errorStream(code: PlanErrorCode, status: number, retryAfterS = 0): Response {
  const body = encodeEvent({ type: "error", code, message: ERROR_MESSAGES[code] }) + encodeEvent({ type: "done" });
  const headers = retryAfterS > 0 ? { ...SSE_HEADERS, "Retry-After": String(retryAfterS) } : SSE_HEADERS;
  return new Response(body, { status, headers });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorStream("bad_request", 400);
  }
  const parsed = planRequestSchema.safeParse(body);
  if (!parsed.success) return errorStream("bad_request", 400);
  const input = withTypedContext(parsed.data, new Date());

  if (isFixtureMode()) return new Response(replayFixture(input), { headers: SSE_HEADERS });

  // Kill switch: AI_ENABLED=false turns planning off without a deploy.
  if (!aiEnabled(process.env.AI_ENABLED)) return errorStream("ai_unavailable", 503);

  const limit = await checkPlan(clientIp(req.headers));
  if (!limit.ok) return errorStream("rate_limited", 429, limit.retryAfterS);

  const sessionId = sessionIdFrom(req);
  const stream = new ReadableStream<Uint8Array>({
    start: (controller) => streamPlan(input, controller, req.signal, sessionId),
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

async function streamPlan(input: ValidPlanRequest, controller: ReadableStreamDefaultController<Uint8Array>, clientSignal: AbortSignal, sessionId: string | null) {
  const encoder = new TextEncoder();
  let closed = false;
  const emit = (event: PlanEvent) => {
    if (closed) return;
    try {
      controller.enqueue(encoder.encode(encodeEvent(event)));
    } catch {
      closed = true;
    }
  };

  // SSE comment lines are ignored by the client decoder; they only keep the connection open.
  const heartbeat = setInterval(() => {
    if (closed) return;
    try {
      controller.enqueue(encoder.encode(HEARTBEAT));
    } catch {
      closed = true;
    }
  }, HEARTBEAT_MS);

  const started = Date.now();
  const signal = AbortSignal.any([clientSignal, AbortSignal.timeout(PLAN_TIMEOUT_MS)]);
  let result: PlanResult | null = null;
  let errorCode: PlanErrorCode | null = null;

  try {
    result = await runPlan(
      input,
      emit,
      { modelTurn: anthropicTurn(), search: searchPlaces, resolve: resolveLocation, loadPrevious: loadSearch, forecast: fetchForecast, now: () => new Date(), newId: randomUUID },
      signal,
    );
    if (routeStops(result.plan).length > 1) {
      emit({ type: "step", id: "route", text: "Working out the walk and tram in between", status: "active" });
      const now = new Date();
      result = { ...result, plan: await addLegs(result.plan, computeLeg, (day, time) => departureFor(day, time, now)) };
      emit({ type: "step", id: "route", text: "Working out the walk and tram in between", status: "done" });
    }
    // Needs the legs: a short ride may meet a tight walking limit.
    result = { ...result, plan: withUnmetNote(result.plan, result.unmet) };
    await saveSearch(result.plan.searchId, { request: input.request, location: input.location, plan: result.plan, places: result.places, walkLimit: result.walkLimit });
    emit({ type: "plan", plan: result.plan });
  } catch (error: unknown) {
    errorCode = error instanceof PlanFailure ? error.code : "internal";
    console.error("plan failed", { code: errorCode, detail: error instanceof Error ? error.message : String(error) });
    emit({ type: "error", code: errorCode, message: ERROR_MESSAGES[errorCode] });
  } finally {
    clearInterval(heartbeat);
    emit({ type: "done" });
    closed = true;
    try {
      controller.close();
    } catch {
      // The client already went away; nothing left to close.
    }
  }

  // A visitor who left the page did not get a failed plan; keep KPIs honest.
  if (clientSignal.aborted && !result) return;
  const durationMs = Date.now() - started;
  if (result?.droppedIds.length) console.warn("plan dropped invented place ids", { count: result.droppedIds.length });
  after(() =>
    recordSearch({
      id: result?.plan.searchId ?? randomUUID(),
      parentId: input.previousSearchId ?? null,
      sessionId,
      request: input.request,
      location: input.location,
      context: input.context,
      plan: result?.plan ?? null,
      toolCalls: result?.toolCalls ?? 0,
      durationMs,
      errorCode,
    }),
  );
}
