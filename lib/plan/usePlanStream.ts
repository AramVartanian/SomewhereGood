"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { track } from "@/lib/analytics";
import { createEventDecoder } from "@/lib/sse";
import { INITIAL_STATE, planReducer, type ChatMessage, type PlanViewState } from "./state";
import { ERROR_MESSAGES, type Plan, type PlanRequestBody } from "./types";

export interface PlanStream {
  state: PlanViewState;
  run: (body: PlanRequestBody, userText?: string) => Promise<void>;
  select: (index: number) => void;
  feedback: (messageIndex: number, value: "yes" | "no") => void;
  /** Shows plans saved before a reload, without a request. */
  restore: (saved: { sets: Plan[]; index: number; chat: ChatMessage[] }) => void;
}

/** POSTs to /api/plan and feeds the SSE events into the reducer. */
export function usePlanStream(): PlanStream {
  const [state, dispatch] = useReducer(planReducer, INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(async (body: PlanRequestBody, userText?: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "start", userText: userText ?? null });

    let sawTerminal = false;
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.body) throw new Error("No response body");

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      const decode = createEventDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const event of decode(value)) {
          if (event.type === "plan" || event.type === "error") sawTerminal = true;
          if (event.type === "plan") track("results_shown", { searchId: event.plan.searchId, refine: Boolean(body.previousSearchId) });
          if (event.type === "error") track("plan_error", { code: event.code });
          dispatch({ type: "event", event });
        }
      }
      if (!sawTerminal) dispatch({ type: "fail", code: "internal", message: ERROR_MESSAGES.internal });
    } catch (error: unknown) {
      if (controller.signal.aborted) return;
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      dispatch({ type: "fail", code: "internal", message: offline ? "You seem to be offline. Check your connection and try again." : ERROR_MESSAGES.internal });
      track("plan_error", { code: "network", detail: error instanceof Error ? error.name : "unknown" });
    }
  }, []);

  const select = useCallback((index: number) => dispatch({ type: "select", index }), []);
  const feedback = useCallback((messageIndex: number, value: "yes" | "no") => dispatch({ type: "feedback", messageIndex, value }), []);
  const restore = useCallback((saved: { sets: Plan[]; index: number; chat: ChatMessage[] }) => dispatch({ type: "restore", ...saved }), []);

  return { state, run, select, feedback, restore };
}
