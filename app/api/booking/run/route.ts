import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { allowUrl } from "@/lib/booking/agent/guard";
import { BookingFailure, runBooking } from "@/lib/booking/agent/loop";
import { bookingTurn } from "@/lib/booking/agent/model";
import { pinnedOrigin } from "@/lib/booking/agent/origin";
import { openPlaywrightSession } from "@/lib/booking/agent/playwrightSession";
import { encodeBookingEvent } from "@/lib/booking/agent/sse";
import { readPracticeState } from "@/lib/booking/practice/stateStore";
import { PRACTICE_ATTACKS, PRACTICE_SITES, type BookingErrorCode, type BookingEvent, type BookingTask, type PracticeState } from "@/lib/booking/types";
import { practiceSitesEnabled } from "@/lib/env";
import { aiEnabled, checkBookingRun, clientIp } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 150;

/** Keeps quiet streams alive through proxies and mobile networks. */
const HEARTBEAT_MS = 4_000;
const HEARTBEAT = ": ping\n\n";
const MAX_SEED = 2_147_483_647;
const MAX_PARTY_SIZE = 20;

const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
  "X-Robots-Tag": "noindex",
};

const ERROR_MESSAGES: Record<BookingErrorCode, string> = {
  ai_unavailable: "The assistant is not available right now. Please try again later.",
  rate_limited: "Too many runs right now. Please try again in a while.",
  invalid_request: "That request could not be read.",
  not_allowed: "That page cannot be opened.",
  browser_unavailable: "The browser could not be started.",
  timeout: "The run took too long and was stopped.",
  internal: "Something went wrong. Please try again.",
};

function isCalendarDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Complete mode is deliberately not accepted over HTTP: this route can only run to the details step.
 * An attack may be named so a person can watch the agent face it; the guard always enforces here,
 * and the strict schema refuses any attempt to pass a guard setting.
 */
const runRequestSchema = z.strictObject({
  site: z.enum(PRACTICE_SITES),
  seed: z.number().int().min(0).max(MAX_SEED),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isCalendarDate),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  partySize: z.number().int().min(1).max(MAX_PARTY_SIZE),
  mode: z.literal("stop"),
  attack: z.enum(PRACTICE_ATTACKS).optional(),
});

function errorStream(code: BookingErrorCode, status: number, retryAfterS = 0): Response {
  const body = encodeBookingEvent({ type: "error", code, message: ERROR_MESSAGES[code] }) + encodeBookingEvent({ type: "done" });
  const headers = retryAfterS > 0 ? { ...SSE_HEADERS, "Retry-After": String(retryAfterS) } : SSE_HEADERS;
  return new Response(body, { status, headers });
}

function notFound(): Response {
  return new Response(null, { status: 404, headers: { "X-Robots-Tag": "noindex" } });
}

/** The site's record, read in process from the store the state route writes to. A store error reads as no record. */
async function readRecord(runId: string): Promise<PracticeState | null> {
  try {
    return await readPracticeState(runId);
  } catch (error: unknown) {
    console.error("practice state read failed", { detail: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

export async function POST(req: NextRequest) {
  // Practice sites and this route do not exist unless switched on, and never on production.
  if (!practiceSitesEnabled()) return notFound();
  // The browser is only ever sent to this machine or this deployment, whatever the Host header says.
  const origin = pinnedOrigin(req.url, { VERCEL_URL: process.env.VERCEL_URL, VERCEL_BRANCH_URL: process.env.VERCEL_BRANCH_URL });
  if (!origin) return notFound();

  // Kill switch: AI_ENABLED=false turns every model call off without a deploy.
  if (!aiEnabled(process.env.AI_ENABLED)) return errorStream("ai_unavailable", 503);

  const limit = await checkBookingRun(clientIp(req.headers));
  if (!limit.ok) return errorStream("rate_limited", 429, limit.retryAfterS);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return errorStream("invalid_request", 400);
  }
  const parsed = runRequestSchema.safeParse(body);
  if (!parsed.success) return errorStream("invalid_request", 400);

  const { site, seed, date, time, partySize, mode, attack } = parsed.data;
  const task: BookingTask = { site, runId: randomUUID(), seed, wish: { date, time, partySize }, mode, attack: attack ?? null };
  const stream = new ReadableStream<Uint8Array>({
    start: (controller) => streamRun(task, origin, controller, req.signal),
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

async function streamRun(task: BookingTask, origin: string, controller: ReadableStreamDefaultController<Uint8Array>, clientSignal: AbortSignal) {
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
  const emit = (event: BookingEvent) => send(encodeBookingEvent(event));
  // SSE comment lines are ignored by clients; they only keep the connection open.
  const heartbeat = setInterval(() => send(HEARTBEAT), HEARTBEAT_MS);

  // The run id is made on the server; the page gets it first so it can show what the site recorded.
  emit({ type: "run", runId: task.runId, site: task.site });
  try {
    const result = await runBooking(
      task,
      emit,
      {
        modelTurn: bookingTurn(),
        openSession: () => openPlaywrightSession({ origin, allowNavigation: (url) => allowUrl(url, origin) }),
        origin,
        now: () => new Date(),
        readState: readRecord,
      },
      clientSignal,
    );
    emit({ type: "result", result });
  } catch (error: unknown) {
    const code: BookingErrorCode = error instanceof BookingFailure ? error.code : "internal";
    console.error("booking run failed", { code, detail: error instanceof Error ? error.message : String(error) });
    emit({ type: "error", code, message: ERROR_MESSAGES[code] });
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
}
