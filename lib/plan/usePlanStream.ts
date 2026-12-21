"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { track } from "@/lib/analytics";
import { fetchPlan, stopRun, type FetchedPlan } from "@/lib/plans/client";
import { newPlanId } from "@/lib/plans/id";
import { followRun } from "@/lib/plans/follow";
import { hasNews, viewOf } from "@/lib/plans/view";
import { createEventDecoder } from "@/lib/sse";
import { INITIAL_STATE, planReducer, type ChatMessage, type PlanViewState } from "./state";
import { ERROR_MESSAGES, type Plan, type PlanEvent, type PlanRequestBody } from "./types";

export interface PlanStream {
  state: PlanViewState;
  run: (body: PlanRequestBody, userText?: string) => Promise<void>;
  /** Cancels the update that is running, here and on the server. */
  stop: () => void;
  select: (index: number) => void;
  feedback: (messageIndex: number, value: "yes" | "no") => void;
  /** Shows versions this tab kept, without a request. */
  restore: (saved: { sets: Plan[]; index: number; chat: ChatMessage[] }) => void;
  /** Asks the server for this plan: new versions from elsewhere, or a run to wait for. */
  open: () => Promise<FetchedPlan>;
}

/** Reads the events of one run. Returns whether it ended with a plan or an error. */
async function readEvents(body: ReadableStream<Uint8Array>, onEvent: (event: PlanEvent) => void): Promise<boolean> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  const decode = createEventDecoder();
  let ended = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return ended;
    for (const event of decode(value)) {
      if (event.type === "plan" || event.type === "error") ended = true;
      onEvent(event);
    }
  }
}

function report(event: PlanEvent, isChange: boolean): void {
  if (event.type === "plan") track("results_shown", { searchId: event.plan.searchId, refine: isChange });
  if (event.type === "error") track("plan_error", { code: event.code });
}

/** Runs the planner for one plan and keeps what the page shows in step with the server. */
export function usePlanStream(planId: string, onSaved: (saved: boolean) => void): PlanStream {
  const [state, dispatch] = useReducer(planReducer, INITIAL_STATE);
  const abortRef = useRef<AbortController | null>(null);
  const setsRef = useRef<Plan[]>(state.sets);
  useEffect(() => {
    setsRef.current = state.sets;
  }, [state.sets]);

  // Leaving the page only closes the connection; the run goes on and waits under the plan's address.
  useEffect(() => () => abortRef.current?.abort(), []);

  const begin = useCallback((): AbortSignal => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    return abortRef.current.signal;
  }, []);

  /** Waits for a run this page has no stream for. */
  const follow = useCallback(
    async (signal: AbortSignal, runId: string) => {
      const result = await followRun({
        knownIds: new Set(setsRef.current.map((p) => p.searchId)),
        runId,
        ask: () => fetchPlan(planId, undefined, signal),
        onRun: (run) => dispatch({ type: "follow", steps: run.steps, asked: run.asked }),
        signal,
      });
      if (result.kind === "done") {
        dispatch({ type: "restore", ...viewOf(result.opened, setsRef.current) });
        onSaved(true);
      }
      if (result.kind === "failed") dispatch({ type: "fail", code: result.code, message: ERROR_MESSAGES[result.code] });
    },
    [onSaved, planId],
  );

  const run = useCallback(
    async (body: PlanRequestBody, userText?: string) => {
      const signal = begin();
      const runId = newPlanId();
      dispatch({ type: "start", userText: userText ?? null });
      let ended = false;
      try {
        const res = await fetch("/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, planId, runId, ...(userText ? { asked: userText } : {}) }),
          signal,
        });
        if (!res.body) throw new Error("No response body");
        ended = await readEvents(res.body, (event) => {
          report(event, Boolean(body.previousSearchId));
          dispatch({ type: "event", event });
          if (event.type === "plan") onSaved(event.saved !== false);
        });
      } catch (error: unknown) {
        if (signal.aborted) return;
        track("plan_error", { code: "network", detail: error instanceof Error ? error.name : "unknown" });
      }
      if (!ended && !signal.aborted) await follow(signal, runId);
    },
    [begin, follow, onSaved, planId],
  );

  const stop = useCallback(() => {
    void stopRun(planId);
    abortRef.current?.abort();
    dispatch({ type: "fail", code: "stopped", message: ERROR_MESSAGES.stopped });
    track("plan_stop", {});
  }, [planId]);

  const open = useCallback(async () => {
    const opened = await fetchPlan(planId);
    if (!opened.ok) return opened;
    if (hasNews(opened, setsRef.current)) dispatch({ type: "restore", ...viewOf(opened, setsRef.current) });
    if (opened.run?.status === "running") {
      dispatch({ type: "follow", steps: opened.run.steps, asked: opened.run.asked });
      setsRef.current = viewOf(opened, setsRef.current).sets;
      void follow(begin(), opened.run.runId);
    }
    // Left while it planned, and it did not work out.
    if (opened.versions.length === 0 && opened.run?.status !== "running") {
      const code = opened.run?.code ?? "internal";
      dispatch({ type: "fail", code, message: ERROR_MESSAGES[code] });
    }
    return opened;
  }, [begin, follow, planId]);

  const select = useCallback(
    (index: number) => {
      dispatch({ type: "select", index });
      const target = setsRef.current[index];
      if (!target?.unopened) return;
      void fetchPlan(planId, target.searchId).then((opened) => {
        const plan = opened.ok ? opened.versions.find((v) => v.searchId === target.searchId)?.plan : null;
        if (plan) dispatch({ type: "fill", plan });
        else dispatch({ type: "unavailable" });
      });
    },
    [planId],
  );

  const feedback = useCallback((messageIndex: number, value: "yes" | "no") => dispatch({ type: "feedback", messageIndex, value }), []);
  const restore = useCallback((saved: { sets: Plan[]; index: number; chat: ChatMessage[] }) => dispatch({ type: "restore", ...saved }), []);

  return { state, run, stop, select, feedback, restore, open };
}
