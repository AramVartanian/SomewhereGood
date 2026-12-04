import { z } from "zod";
import { safeHttpUrl } from "@/lib/net/safeUrl";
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
/** The server keeps a search for 60 minutes; a refinement needs it, so a saved plan is restored for 55 at most. */
export const MAX_STATE_AGE_MS = 55 * 60 * 1000;

export interface SavedPlanState {
  /** The request these plans answer (its query string); restored only for the same request. */
  requestKey: string;
  sets: Plan[];
  index: number;
  chat: ChatMessage[];
  context: PlanContext;
  pinned: string[];
  /** When it was saved, in ms since the epoch. */
  savedAt: number;
}

type ClearableStorage = SimpleStorage & { removeItem?: (key: string) => void };

/** sessionStorage can be edited by hand or by other code on the origin: links must be web links before they reach an href. */
const webLink = z.string().refine((u) => safeHttpUrl(u) !== null);
const placeSchema = z
  .object({
    id: z.string(),
    number: z.number(),
    name: z.string(),
    address: z.string(),
    lat: z.number(),
    lng: z.number(),
    pinLabel: z.string(),
    isMain: z.boolean(),
    why: z.string(),
    googleMapsUri: webLink,
    websiteUri: webLink.nullable(),
    photo: z.object({ name: z.string(), authors: z.array(z.object({ name: z.string(), uri: webLink.nullable() }).passthrough()) }).passthrough().nullable(),
  })
  .passthrough();
const sectionSchema = z.object({ heading: z.string(), subtitle: z.string(), places: z.array(placeSchema) }).passthrough();
const stopSchema = z.object({ time: z.string(), label: z.string(), placeId: z.string(), placeName: z.string(), number: z.number() }).passthrough();
const planSchema = z
  .object({ searchId: z.string(), title: z.string(), dayName: z.string(), sections: z.array(sectionSchema), timeline: z.array(stopSchema), legs: z.array(z.unknown()) })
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
    savedAt: z.number().int().nonnegative(),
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

function parseState(raw: string): SavedPlanState | null {
  try {
    const parsed = stateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? (parsed.data as unknown as SavedPlanState) : null;
  } catch {
    return null;
  }
}

function isFresh(state: SavedPlanState, now: number): boolean {
  const age = now - state.savedAt;
  return age >= 0 && age <= MAX_STATE_AGE_MS;
}

/**
 * The saved state for this request, or null when there is none, it looks wrong
 * or it is older than MAX_STATE_AGE_MS. A state that looks wrong or is too old is cleared,
 * so the page plans again from the original request.
 */
export function loadPlanState(storage: ClearableStorage | null, requestKey: string, now: number = Date.now()): SavedPlanState | null {
  let raw: string | null | undefined;
  try {
    raw = storage?.getItem(PLAN_STATE_KEY);
  } catch {
    return null;
  }
  if (raw === null || raw === undefined) return null;
  const state = raw.length > MAX_STATE_CHARS ? null : parseState(raw);
  if (!state || !isFresh(state, now)) {
    clearPlanState(storage);
    return null;
  }
  return state.requestKey === requestKey ? state : null;
}

export function clearPlanState(storage: ClearableStorage | null): void {
  try {
    if (storage?.removeItem) storage.removeItem(PLAN_STATE_KEY);
    else storage?.setItem(PLAN_STATE_KEY, "");
  } catch {
    // Nothing to clear when storage is blocked.
  }
}
