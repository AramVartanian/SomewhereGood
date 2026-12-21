"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { createLabDecoder } from "@/lib/booking/lab/events";
import type { RunRequestBody } from "@/lib/booking/lab/request";
import { INITIAL_RUN_STATE, labRunReducer, type LabRunState } from "@/lib/booking/lab/runState";

const RUN_ENDPOINT = "/api/booking/run";
const MESSAGES = {
  noAnswer: "The run ended without a result.",
  offline: "You seem to be offline. Check your connection and try again.",
  network: "The run could not be reached. Is the server running with the practice sites on?",
} as const;

export interface BookingRun {
  state: LabRunState;
  start: (body: RunRequestBody) => Promise<void>;
  reset: () => void;
}

/** POSTs to the run route and feeds its server-sent events into the reducer. */
export function useBookingRun(): BookingRun {
  const [state, dispatch] = useReducer(labRunReducer, INITIAL_RUN_STATE);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = useCallback(async (body: RunRequestBody) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "start" });

    let sawAnswer = false;
    try {
      const res = await fetch(RUN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.body) throw new Error("No response body");

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      const decode = createLabDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const event of decode(value)) {
          if (event.type === "result" || event.type === "error") sawAnswer = true;
          dispatch({ type: "event", event });
        }
      }
      // The stream may close without its last frame; the run is over either way.
      dispatch(sawAnswer ? { type: "event", event: { type: "done" } } : { type: "fail", message: MESSAGES.noAnswer });
    } catch {
      if (controller.signal.aborted) return;
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      dispatch({ type: "fail", message: isOffline ? MESSAGES.offline : MESSAGES.network });
    }
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: "reset" });
  }, []);

  return { state, start, reset };
}
