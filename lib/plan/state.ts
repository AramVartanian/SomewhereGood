import type { Plan, PlanErrorCode, PlanEvent, StepStatus } from "./types";

export interface StepView {
  id: string;
  text: string;
  status: StepStatus;
}

export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  isError?: boolean;
}

export interface PlanViewState {
  phase: "thinking" | "results" | "error";
  /** True while a refinement runs on top of existing results. */
  refining: boolean;
  steps: StepView[];
  needs: string[];
  sets: Plan[];
  index: number;
  error: { code: PlanErrorCode; message: string } | null;
  chat: ChatMessage[];
}

export type PlanAction =
  | { type: "start"; userText: string | null }
  | { type: "event"; event: PlanEvent }
  | { type: "select"; index: number }
  | { type: "fail"; code: PlanErrorCode; message: string };

export const INITIAL_STATE: PlanViewState = {
  phase: "thinking",
  refining: false,
  steps: [],
  needs: [],
  sets: [],
  index: 0,
  error: null,
  chat: [],
};

function upsertStep(steps: StepView[], step: StepView): StepView[] {
  const exists = steps.some((s) => s.id === step.id);
  return exists ? steps.map((s) => (s.id === step.id ? step : s)) : [...steps, step];
}

function planSummary(plan: Plan): string {
  const count = plan.sections.reduce((n, s) => n + s.places.length, 0);
  return `Here is "${plan.title}": ${count} ${count === 1 ? "place" : "places"} from Google Maps. Tell me what to change.`;
}

function applyEvent(state: PlanViewState, event: PlanEvent): PlanViewState {
  switch (event.type) {
    case "step":
      return { ...state, steps: upsertStep(state.steps, { id: event.id, text: event.text, status: event.status }) };
    case "needs":
      return { ...state, needs: event.needs };
    case "plan": {
      const sets = [...state.sets, event.plan];
      return {
        ...state,
        phase: "results",
        refining: false,
        sets,
        index: sets.length - 1,
        needs: event.plan.needs.length ? event.plan.needs : state.needs,
        steps: state.steps.map((s) => ({ ...s, status: "done" as const })),
        chat: [...state.chat, { role: "assistant", text: planSummary(event.plan) }],
      };
    }
    case "error":
      return failed(state, event.code, event.message);
    case "done":
      return state;
  }
}

function failed(state: PlanViewState, code: PlanErrorCode, message: string): PlanViewState {
  if (state.sets.length > 0) {
    return { ...state, phase: "results", refining: false, chat: [...state.chat, { role: "assistant", text: message, isError: true }] };
  }
  return { ...state, phase: "error", refining: false, error: { code, message } };
}

export function planReducer(state: PlanViewState, action: PlanAction): PlanViewState {
  switch (action.type) {
    case "start": {
      const hasResults = state.sets.length > 0;
      return {
        ...state,
        phase: hasResults ? "results" : "thinking",
        refining: hasResults,
        steps: [],
        needs: hasResults ? state.needs : [],
        error: null,
        chat: action.userText ? [...state.chat, { role: "user", text: action.userText }] : state.chat,
      };
    }
    case "event":
      return applyEvent(state, action.event);
    case "select":
      return action.index >= 0 && action.index < state.sets.length ? { ...state, index: action.index } : state;
    case "fail":
      return failed(state, action.code, action.message);
  }
}
