import { z } from "zod";
import type { ChatMessage } from "./state";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO, type Plan, type PlanContext } from "./types";
import type { SimpleStorage } from "./url";

/** Plans, chat, settings and pins of the open plan, so Reload and Back do not ask the planner again. */
export const PLAN_STATE_KEY = "sg:plan-state";
/** sessionStorage holds about 5 MB per origin; stay well under it. */
export const MAX_STATE_CHARS = 1_500_000;
/** Versions kept when the state gets too large. */
export const KEEP_SETS = 5;
const MAX_PINS = 6;

export interface SavedPlanState {
  /** The request these plans answer (its query string); restored only for the same request. */
  requestKey: string;
  sets: Plan[];
  index: number;
  chat: ChatMessage[];
  context: PlanContext;
  pinned: string[];
}

type ClearableStorage = SimpleStorage & { removeItem?: (key: string) => void };

// Plans are checked shallowly: they were written by this page.
const planSchema = z
  .object({ searchId: z.string(), title: z.string(), dayName: z.string(), sections: z.array(z.unknown()), timeline: z.array(z.unknown()), legs: z.array(z.unknown()) })
  .passthrough();
const chatSchema = z.object({ role: z.enum(["user", "assistant"]), text: z.string() }).passthrough();
const contextSchema = z.object({
  who: z.enum(WHO).nullable(),
  size: z.number().int().min(1).max(20).nullable(),
  budget: z.enum(BUDGET).nullable(),
  budgetChf: z.number().int().min(1).max(2000).nullable().optional(),
  when: z.enum(WHEN).nullable(),
  distance: z.enum(DISTANCE).nullable(),
  energy: z.enum(ENERGY).nullable(),
});
const stateSchema = z
  .object({
    requestKey: z.string(),
    sets: z.array(planSchema).min(1),
    index: z.number().int().min(0),
    chat: z.array(chatSchema),
    context: contextSchema,
    pinned: z.array(z.string()).max(MAX_PINS),
  })
  .refine((s) => s.index < s.sets.length);

/** Only the last KEEP_SETS versions, with the selected one moved along. */
export function trimSets(state: SavedPlanState): SavedPlanState {
  const dropped = Math.max(0, state.sets.length - KEEP_SETS);
  if (dropped === 0) return state;
  return { ...state, sets: state.sets.slice(dropped), index: Math.max(0, state.index - dropped) };
}

/** Saves the state; trims old versions when too large and gives up (clearing) when still too large. */
export function savePlanState(storage: ClearableStorage | null, state: SavedPlanState): boolean {
  if (!storage) return false;
  try {
    let json = JSON.stringify(state);
    if (json.length > MAX_STATE_CHARS) json = JSON.stringify(trimSets(state));
    if (json.length > MAX_STATE_CHARS) {
      clearPlanState(storage);
      return false;
    }
    storage.setItem(PLAN_STATE_KEY, json);
    return true;
  } catch {
    // Full or blocked storage: the page still works, it just will not survive a reload.
    return false;
  }
}

/** The saved state for this request, or null when there is none or it looks wrong. */
export function loadPlanState(storage: SimpleStorage | null, requestKey: string): SavedPlanState | null {
  try {
    const raw = storage?.getItem(PLAN_STATE_KEY);
    if (!raw || raw.length > MAX_STATE_CHARS) return null;
    const parsed = stateSchema.safeParse(JSON.parse(raw));
    if (!parsed.success || parsed.data.requestKey !== requestKey) return null;
    return parsed.data as unknown as SavedPlanState;
  } catch {
    return null;
  }
}

export function clearPlanState(storage: ClearableStorage | null): void {
  try {
    if (storage?.removeItem) storage.removeItem(PLAN_STATE_KEY);
    else storage?.setItem(PLAN_STATE_KEY, "");
  } catch {
    // Nothing to clear when storage is blocked.
  }
}
