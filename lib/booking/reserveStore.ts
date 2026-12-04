import { IDLE, type ReserveState } from "@/lib/booking/reserveState";

/**
 * One Reserve state per place, shared by the card, the timeline and the
 * "Book these" list. The key holds the saved plan and the place, so a new
 * plan version never shows an answer that belongs to an older one.
 */
export type ReserveStates = Readonly<Record<string, ReserveState>>;

export function reserveKey(searchId: string, placeId: string): string {
  return `${searchId}:${placeId}`;
}

export function stateOf(states: ReserveStates, key: string): ReserveState {
  return states[key] ?? IDLE;
}

/** Marks a lookup as running. Null when one is already running, so a second tap changes nothing. */
export function beginLookup(states: ReserveStates, key: string): ReserveStates | null {
  return stateOf(states, key).phase === "checking" ? null : { ...states, [key]: { phase: "checking" } };
}

/** Keeps a finished lookup only while that key is still waiting for one. */
export function finishLookup(states: ReserveStates, key: string, result: ReserveState): ReserveStates {
  return stateOf(states, key).phase === "checking" ? { ...states, [key]: result } : states;
}
