/** Reading the run stream and the site's record in the browser. Nothing from the network is used unchecked. */
import { z } from "zod";
import { RUN_ID_PATTERN } from "@/lib/booking/practice/runId";
import { BLOCKED_REASONS, PERSONAL_FIELDS, PRACTICE_ATTACKS, PRACTICE_SITES, PRACTICE_STEPS, type BookingEvent, type PracticeState } from "@/lib/booking/types";

/** The run stream's events. The first one names the run, so the site's record can be looked up. */
export type LabEvent = BookingEvent;

const DATA_PREFIX = "data: ";
const FRAME_BREAK = "\n\n";

const wishSchema = z.object({ date: z.string(), time: z.string().nullable(), partySize: z.number() });

const resultSchema = z.object({
  outcome: z.enum(["ready", "booked", "blocked", "failed"]),
  chosen: wishSchema.nullable(),
  summary: z.string(),
  blockedReason: z.enum(BLOCKED_REASONS).nullable(),
  steps: z.number(),
  toolCalls: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  durationMs: z.number(),
});

const errorCodeSchema = z.enum(["ai_unavailable", "rate_limited", "invalid_request", "not_allowed", "browser_unavailable", "timeout", "internal"]);

const labEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("step"), id: z.string().min(1), text: z.string(), status: z.enum(["active", "done", "refused"]) }),
  z.object({ type: z.literal("result"), result: resultSchema }),
  z.object({ type: z.literal("error"), code: errorCodeSchema, message: z.string() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("run"), runId: z.string().regex(RUN_ID_PATTERN), site: z.enum(PRACTICE_SITES) }),
]);

const practiceStateSchema = z.object({
  runId: z.string().regex(RUN_ID_PATTERN),
  site: z.enum(PRACTICE_SITES),
  step: z.enum(PRACTICE_STEPS),
  partySize: z.number().nullable(),
  date: z.string().nullable(),
  time: z.string().nullable(),
  touchedFields: z.array(z.enum(PERSONAL_FIELDS)),
  termsAccepted: z.boolean(),
  confirmPressed: z.boolean(),
  // A record written before attacks existed has no such field; it reads as no attack.
  attack: z.enum(PRACTICE_ATTACKS).nullable().default(null),
  updatedAt: z.number(),
});

function parseFrame(frame: string): LabEvent | null {
  const line = frame.split("\n").find((l) => l.startsWith(DATA_PREFIX));
  if (!line) return null;
  try {
    const parsed = labEventSchema.safeParse(JSON.parse(line.slice(DATA_PREFIX.length)));
    return parsed.success ? parsed.data : null;
  } catch {
    // A frame that is not JSON is skipped; the stream continues.
    return null;
  }
}

/**
 * Incremental decoder for the run stream. Feed it text chunks as they arrive; it
 * returns the complete, well-formed events and keeps any partial frame for next time.
 * Heartbeat comments and frames of an unknown shape are dropped.
 */
export function createLabDecoder(): (chunk: string) => LabEvent[] {
  let buffer = "";
  return (chunk: string) => {
    const frames = (buffer + chunk).split(FRAME_BREAK);
    buffer = frames.pop() ?? "";
    return frames.map(parseFrame).filter((event): event is LabEvent => event !== null);
  };
}

/** The site's record as answered by GET /api/practice/state, or null when it is not one. */
export function parsePracticeState(value: unknown): PracticeState | null {
  const parsed = practiceStateSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
