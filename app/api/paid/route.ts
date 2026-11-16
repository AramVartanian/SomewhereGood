import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { events, paidRequests } from "@/lib/db/schema";
import { loadSearch } from "@/lib/plan/store";
import { check, clientIp } from "@/lib/ratelimit";
import { sessionIdFrom } from "@/lib/session";
import { appVariant } from "@/lib/variant";

const paidSchema = z.object({
  searchId: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  visitDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  notes: z.string().trim().max(2_000).nullable(),
  request: z.string().trim().max(500).nullable(),
});

export async function POST(req: NextRequest) {
  const limit = await check("paid", clientIp(req.headers));
  if (!limit.ok) {
    return NextResponse.json(
      { success: false, error: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterS) } },
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
  }
  const parsed = paidSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Please check your name and email." }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    console.error("paid request received but DATABASE_URL is not configured");
    return NextResponse.json({ success: false, error: "We could not save your request. Please try again later." }, { status: 503 });
  }

  const { searchId, name, email, visitDate, notes, request } = parsed.data;
  // The plan snapshot comes from our own store, never from the client.
  const stored = searchId ? await loadSearch(searchId) : null;

  try {
    await db.insert(paidRequests).values({
      searchId,
      name,
      email,
      visitDate,
      notes: [request && `Request: ${request}`, notes].filter(Boolean).join("\n\n") || null,
      planSnapshot: stored?.plan ?? null,
    });
    await db.insert(events).values({ name: "paid_submitted", props: { searchId }, sessionId: sessionIdFrom(req), variant: appVariant() });
  } catch (error: unknown) {
    console.error("paid insert failed", { detail: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ success: false, error: "We could not save your request. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

/** Close to Zurich users and to the Neon database. */
export const preferredRegion = "fra1";
