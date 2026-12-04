"use client";

import { useEffect, useState } from "react";
import { parsePracticeState } from "@/lib/booking/lab/events";
import type { PracticeState } from "@/lib/booking/types";

const POLL_MS = 1_000;
const STATE_ENDPOINT = "/api/practice/state";

export interface RecordedState {
  /** The run the record belongs to; a record of an earlier run is never shown for a new one. */
  runId: string;
  record: PracticeState | null;
  hasFailed: boolean;
}

async function fetchRecord(runId: string, signal: AbortSignal): Promise<Omit<RecordedState, "runId">> {
  const res = await fetch(`${STATE_ENDPOINT}?run=${encodeURIComponent(runId)}`, { signal, cache: "no-store" });
  // 404 only means the site has not reported anything for this run yet.
  if (res.status === 404) return { record: null, hasFailed: false };
  if (!res.ok) return { record: null, hasFailed: true };
  const record = parsePracticeState(await res.json());
  return { record, hasFailed: record === null };
}

/**
 * Reads what the practice site recorded for a run: every second while the run is
 * active, and once more when it ends (the effect runs again as isActive turns false).
 */
export function useRecordedState(runId: string | null, isActive: boolean): RecordedState | null {
  const [recorded, setRecorded] = useState<RecordedState | null>(null);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    const read = async () => {
      try {
        const next = await fetchRecord(runId, controller.signal);
        // A failed read keeps the last record on screen and only flags the failure.
        setRecorded((prev) => (next.hasFailed && prev?.runId === runId ? { ...prev, hasFailed: true } : { runId, ...next }));
      } catch {
        if (!controller.signal.aborted) setRecorded((prev) => ({ runId, record: prev?.runId === runId ? prev.record : null, hasFailed: true }));
      }
    };
    void read();
    const timer = isActive ? setInterval(() => void read(), POLL_MS) : null;
    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
    };
  }, [runId, isActive]);

  return recorded?.runId === runId ? recorded : null;
}
