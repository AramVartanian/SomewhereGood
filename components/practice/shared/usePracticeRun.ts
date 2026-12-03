"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PracticePatch } from "@/lib/booking/practice/state";
import type { PracticeSiteId } from "@/lib/booking/types";

const STATE_ENDPOINT = "/api/practice/state";

export interface PracticeReporter {
  /** Sends one change to the state store. Reports go out one after another, in order. */
  report: (patch: PracticePatch) => Promise<void>;
  /** True when a report could not be stored; the page says so. */
  hasReportError: boolean;
}

async function postPatch(site: PracticeSiteId, runId: string, patch: PracticePatch): Promise<void> {
  const res = await fetch(STATE_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ runId, site, patch }),
    // Lets a report finish when the page navigates right after it.
    keepalive: true,
  });
  if (!res.ok) throw new Error(`Practice state report failed with ${res.status}`);
}

/**
 * Reports what happens on a practice site to the state store. `onMount` is sent
 * once when the page opens, so a run exists as soon as its page was seen.
 */
export function usePracticeRun(site: PracticeSiteId, runId: string, onMount?: PracticePatch): PracticeReporter {
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [hasReportError, setHasReportError] = useState(false);
  const initial = useRef(onMount);

  const report = useCallback(
    (patch: PracticePatch): Promise<void> => {
      const next = queue.current.then(() => postPatch(site, runId, patch)).catch(() => setHasReportError(true));
      queue.current = next;
      return next;
    },
    [site, runId],
  );

  useEffect(() => {
    if (initial.current) void report(initial.current);
  }, [report]);

  return { report, hasReportError };
}
