import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { EVENT_NAMES } from "@/lib/analytics";
import { getDb } from "@/lib/db/client";
import { check, clientIp } from "@/lib/ratelimit";
import { events } from "@/lib/db/schema";
import { sessionIdFrom } from "@/lib/session";
import { appVariant } from "@/lib/variant";

const MAX_BODY_BYTES = 2_048;

const eventSchema = z.object({
  name: z.enum(EVENT_NAMES),
  props: z.record(z.string().max(40), z.union([z.string().max(300), z.number(), z.boolean(), z.null()])).optional(),
});

export async function POST(req: NextRequest) {
  const limit = await check("events", clientIp(req.headers));
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(limit.retryAfterS) } });

  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return NextResponse.json({ error: "Too large" }, { status: 413 });

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = eventSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Invalid event" }, { status: 400 });

  const db = getDb();
  if (db) {
    try {
      await db.insert(events).values({ name: parsed.data.name, props: parsed.data.props ?? null, sessionId: sessionIdFrom(req), variant: appVariant() });
    } catch (error: unknown) {
      console.error("event insert failed", { name: parsed.data.name, detail: error instanceof Error ? error.message : String(error) });
    }
  }
  return new NextResponse(null, { status: 204 });
}

/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";
