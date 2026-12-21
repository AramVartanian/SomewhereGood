import "server-only";
import { removeSearches } from "@/lib/plan/store";
import { forgetSearches, recordSearch, type SearchLog } from "@/lib/searches";
import { isGone, noteSearch } from "./store";

/**
 * Writes a run to the log so that deleting its plan later finds the row. When
 * the plan was deleted while the run was going, the text is taken out again.
 */
export async function logRun(planId: string | undefined, log: SearchLog): Promise<void> {
  try {
    if (planId) await noteSearch(planId, log.id);
    await recordSearch(log);
    if (planId && (await isGone(planId))) await Promise.all([forgetSearches([log.id]), removeSearches([log.id])]);
  } catch (error: unknown) {
    console.error("run log failed", { detail: error instanceof Error ? error.message : String(error) });
  }
}
