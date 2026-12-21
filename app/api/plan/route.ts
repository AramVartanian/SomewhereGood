import { randomUUID } from "node:crypto";
import { after, type NextRequest } from "next/server";
import { plannerTurn } from "@/lib/agent/model";
import { PlanFailure, runPlan, type PlanResult } from "@/lib/agent/loop";
import { withUnmetNote } from "@/lib/agent/unmet";
import { nextDateFor } from "@/lib/booking/wish";
import { isFixtureMode } from "@/lib/env";
import { replayFixture } from "@/lib/plan/fixture";
import { addLegs, routeStops } from "@/lib/plan/legs";
import { computeLeg, departureFor } from "@/lib/routes/client";
import { fetchForecast } from "@/lib/weather/client";
import { resolveLocation, searchPlaces } from "@/lib/places/client";
import { aiEnabled, checkPlan, clientIp } from "@/lib/ratelimit";
import { planRequestSchema, type ValidPlanRequest } from "@/lib/plan/request";
import { withTypedContext } from "@/lib/plan/typedContext";
import { saveSearch } from "@/lib/plan/store";
import { logRun } from "@/lib/plans/logRun";
import { findSearch } from "@/lib/plans/open";
import { startRunKeeper } from "@/lib/plans/runKeeper";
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
/** How often a run looks whether the visitor pressed Stop. */
const STOP_CHECK_MS = 2_000;

const ROUTE_STEP = "Working out the walk and tram in between";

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
  if (!parsed.success) {
    const onlyCity = parsed.error.issues.every((issue) => issue.path[0] === "location");
    return errorStream(onlyCity ? "location_not_found" : "bad_request", 400);
  }
  const input = withTypedContext(parsed.data, new Date());

  if (isFixtureMode()) return new Response(replayFixture(input), { headers: SSE_HEADERS });

  // Kill switch: AI_ENABLED=false turns planning off without a deploy.
  if (!aiEnabled(process.env.AI_ENABLED)) return errorStream("ai_unavailable", 503);

  const limit = await checkPlan(clientIp(req.headers));
  if (!limit.ok) return errorStream("rate_limited", 429, limit.retryAfterS);

  const sessionId = sessionIdFrom(req);
  let work: Promise<void> = Promise.resolve();
  const stream = new ReadableStream<Uint8Array>({
    start: (controller) => {
      work = streamPlan(input, controller, sessionId);
    },
  });
  // The run goes on when the visitor leaves the page: the plan waits for them under its address.
  after(() => work);
  return new Response(stream, { headers: SSE_HEADERS });
}

interface Outlet {
  emit: (event: PlanEvent) => void;
  close: () => void;
}

/** Sends events while somebody listens; a page that went away changes nothing for the run. */
function openOutlet(controller: ReadableStreamDefaultController<Uint8Array>): Outlet {
  const encoder = new TextEncoder();
  let closed = false;
  const send = (chunk: string) => {
    if (closed) return;
    try {
      controller.enqueue(encoder.encode(chunk));
    } catch {
      closed = true;
    }
  };
  // SSE comment lines are ignored by the client decoder; they only keep the connection open.
  const heartbeat = setInterval(() => send(HEARTBEAT), HEARTBEAT_MS);
  return {
    emit: (event) => send(encodeEvent(event)),
    close: () => {
      clearInterval(heartbeat);
      closed = true;
      try {
        controller.close();
      } catch {
        // The visitor already went away; nothing left to close.
      }
    },
  };
}

function errorCodeOf(error: unknown, stop: AbortSignal): PlanErrorCode {
  if (stop.aborted) return "stopped";
  return error instanceof PlanFailure ? error.code : "internal";
}

/** Refinements need the search for an hour; without storage the plan is still shown. */
async function keepSearch(input: ValidPlanRequest, result: PlanResult): Promise<void> {
  try {
    await saveSearch(result.plan.searchId, { request: input.request, location: input.location, plan: result.plan, places: result.places, walkLimit: result.walkLimit });
  } catch (error: unknown) {
    console.error("search save failed", { detail: error instanceof Error ? error.message : String(error) });
  }
}

async function withRoutes(result: PlanResult, emit: (event: PlanEvent) => void): Promise<PlanResult> {
  if (routeStops(result.plan).length < 2) return result;
  emit({ type: "step", id: "route", text: ROUTE_STEP, status: "active" });
  const now = new Date();
  const plan = await addLegs(result.plan, computeLeg, (day, time) => departureFor(day, time, now, result.plan.timeZone));
  emit({ type: "step", id: "route", text: ROUTE_STEP, status: "done" });
  return { ...result, plan };
}

async function streamPlan(input: ValidPlanRequest, controller: ReadableStreamDefaultController<Uint8Array>, sessionId: string | null): Promise<void> {
  const outlet = openOutlet(controller);
  const keeper = startRunKeeper(input, input.runId ?? randomUUID());
  const emit = (event: PlanEvent) => {
    keeper.note(event);
    outlet.emit(event);
  };
  const stop = new AbortController();
  const stopIfAsked = async () => {
    if (!stop.signal.aborted && (await keeper.isStopped())) stop.abort();
  };
  const stopCheck = setInterval(() => void stopIfAsked(), STOP_CHECK_MS);

  const started = Date.now();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(PLAN_TIMEOUT_MS)]);
  let result: PlanResult | null = null;
  let errorCode: PlanErrorCode | null = null;

  try {
    const planned = await runPlan(
      input,
      emit,
      {
        modelTurn: plannerTurn(),
        search: searchPlaces,
        resolve: resolveLocation,
        loadPrevious: (searchId) => findSearch(searchId, input.planId),
        forecast: fetchForecast,
        now: () => new Date(),
        newId: randomUUID,
      },
      signal,
    );
    const routed = await withRoutes(planned, emit);
    await stopIfAsked();
    if (stop.signal.aborted) throw new PlanFailure("stopped", "Stopped by the visitor");
    // Needs the legs: a short ride may meet a tight walking limit.
    const plan = {
      ...withUnmetNote(routed.plan, routed.unmet),
      date: nextDateFor(routed.plan.dayName, new Date(), routed.plan.timeZone),
      agent: keeper.agentRecord(routed.places.length),
    };
    result = { ...routed, plan };
    await keepSearch(input, result);
    const saved = await keeper.finish(plan, result.walkLimit);
    outlet.emit({ type: "plan", plan, saved });
  } catch (error: unknown) {
    errorCode = errorCodeOf(error, stop.signal);
    if (errorCode !== "stopped") console.error("plan failed", { code: errorCode, detail: error instanceof Error ? error.message : String(error) });
    await keeper.fail(errorCode);
    outlet.emit({ type: "error", code: errorCode, message: ERROR_MESSAGES[errorCode] });
  } finally {
    clearInterval(stopCheck);
    outlet.emit({ type: "done" });
    outlet.close();
  }

  // A run the visitor stopped is not a failed plan; keep KPIs honest.
  if (errorCode === "stopped") return;
  if (result?.droppedIds.length) console.warn("plan dropped invented place ids", { count: result.droppedIds.length });
  await logRun(input.planId, {
    id: result?.plan.searchId ?? randomUUID(),
    parentId: input.previousSearchId ?? null,
    sessionId,
    request: input.request,
    location: input.location,
    context: input.context,
    plan: result?.plan ?? null,
    toolCalls: result?.toolCalls ?? 0,
    durationMs: Date.now() - started,
    errorCode,
  });
}
