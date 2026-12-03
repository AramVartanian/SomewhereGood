import "server-only";
import { isValidRunId, practiceKey } from "@/lib/booking/practice/state";
import type { PracticeState } from "@/lib/booking/types";
import { kv, type KeyValueStore } from "@/lib/redis";

/** What a practice site recorded for a run, read straight from the store the state route writes to. */
export async function readPracticeState(runId: string, store: Pick<KeyValueStore, "get"> = kv()): Promise<PracticeState | null> {
  if (!isValidRunId(runId)) return null;
  return store.get<PracticeState>(practiceKey(runId));
}
