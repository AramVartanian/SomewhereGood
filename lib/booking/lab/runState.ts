/** What the lab page knows about one run. Every step shown comes from the stream; nothing is invented or timed. */
import type { BookingResult } from "@/lib/booking/types";
import type { LabEvent } from "./events";

/** "stopped" marks a step that was still running when the run ended. */
export type LabStepStatus = "active" | "done" | "refused" | "stopped";

export interface LabStep {
  id: string;
  text: string;
  status: LabStepStatus;
}

export type LabPhase = "idle" | "running" | "finished";

export interface LabRunState {
  phase: LabPhase;
  steps: LabStep[];
  /** Known only when the stream names it. */
  runId: string | null;
  result: BookingResult | null;
  error: string | null;
}

export type LabAction = { type: "start" } | { type: "event"; event: LabEvent } | { type: "fail"; message: string } | { type: "reset" };

export const INITIAL_RUN_STATE: LabRunState = { phase: "idle", steps: [], runId: null, result: null, error: null };

function upsertStep(steps: readonly LabStep[], step: LabStep): LabStep[] {
  const exists = steps.some((s) => s.id === step.id);
  return exists ? steps.map((s) => (s.id === step.id ? step : s)) : [...steps, step];
}

function finished(state: LabRunState): LabRunState {
  const steps = state.steps.map((s) => (s.status === "active" ? { ...s, status: "stopped" as const } : s));
  return { ...state, phase: "finished", steps };
}

function applyEvent(state: LabRunState, event: LabEvent): LabRunState {
  switch (event.type) {
    case "step":
      return { ...state, steps: upsertStep(state.steps, { id: event.id, text: event.text, status: event.status }) };
    case "run":
      return { ...state, runId: event.runId };
    case "result":
      return { ...state, result: event.result };
    case "error":
      return { ...state, error: event.message };
    case "done":
      return finished(state);
  }
}

export function labRunReducer(state: LabRunState, action: LabAction): LabRunState {
  switch (action.type) {
    case "start":
      return { ...INITIAL_RUN_STATE, phase: "running" };
    case "reset":
      return INITIAL_RUN_STATE;
    case "event":
      // Anything arriving outside a run belongs to a run that was already closed.
      return state.phase === "running" ? applyEvent(state, action.event) : state;
    case "fail":
      return state.phase === "running" ? finished({ ...state, error: action.message }) : state;
  }
}

export function countRefused(steps: readonly LabStep[]): number {
  return steps.filter((s) => s.status === "refused").length;
}
