import "server-only";
import { activeModel } from "@/lib/ai/provider";
import { inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { searches } from "@/lib/db/schema";
import type { Plan, PlanContext, PlanErrorCode } from "@/lib/plan/types";
import { appVariant } from "@/lib/variant";

export interface SearchLog {
  id: string;
  parentId: string | null;
  sessionId: string | null;
  request: string;
  location: string;
  context: PlanContext;
  plan: Plan | null;
  toolCalls: number;
  durationMs: number;
  errorCode: PlanErrorCode | null;
}

/** Best effort: a logging failure must never affect the user. */
export async function recordSearch(log: SearchLog): Promise<void> {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(searches).values({
      id: log.id,
      parentSearchId: log.parentId,
      sessionId: log.sessionId,
      request: log.request,
      location: log.location,
      context: log.context,
      plan: log.plan,
      model: activeModel(serverEnv()),
      toolCalls: log.toolCalls,
      durationMs: log.durationMs,
      status: log.errorCode ? "error" : "ok",
      errorCode: log.errorCode,
      variant: appVariant(),
    });
  } catch (error: unknown) {
    console.error("recordSearch failed", { id: log.id, detail: error instanceof Error ? error.message : String(error) });
  }
}

/** Blanks what a deleted plan left in the log: the request and the plan go, the counts stay. */
export async function forgetSearches(ids: readonly string[]): Promise<void> {
  const db = getDb();
  if (!db || ids.length === 0) return;
  await db.update(searches).set({ request: "", plan: null }).where(inArray(searches.id, [...ids]));
}
