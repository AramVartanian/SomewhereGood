import { createLocalList, type LocalStore } from "@/lib/localList";
import { cityName } from "@/lib/plan/cityName";
import type { Plan, PlanPlace } from "@/lib/plan/types";

/**
 * The places this visitor hearted. Google allows keeping a place's id but not
 * its name or rating, so those are read again when the list is shown.
 */

export const MAX_PLACES = 40;
/** What the planner accepts as places to keep. */
const MAX_PINS = 6;

export interface PlaceEntry {
  id: string;
  city: string;
  /** What a new plan has to be asked for to land in the same city. */
  location: string;
  /** The agent's reason, our own text. */
  why: string;
  addedAt: number;
}

function parseEntry(item: unknown): PlaceEntry | null {
  if (typeof item !== "object" || item === null) return null;
  const e = item as Record<string, unknown>;
  const isValid = [e.id, e.city, e.location, e.why].every((v) => typeof v === "string") && e.id !== "" && typeof e.addedAt === "number";
  return isValid ? (item as PlaceEntry) : null;
}

export function createPlaceLibrary(storage?: () => LocalStore | null) {
  const list = createLocalList<PlaceEntry>("sg:places", parseEntry, (items) => items.slice(0, MAX_PLACES), storage);
  return {
    subscribe: list.subscribe,
    read: list.read,
    /** False when the list is full or the browser would not keep it: an older heart never disappears silently. */
    add(place: PlanPlace, plan: Plan, location: string, now: number = Date.now()): boolean {
      const others = list.read().filter((e) => e.id !== place.id);
      if (others.length >= MAX_PLACES) return false;
      const entry: PlaceEntry = { id: place.id, city: cityName(plan.location), location, why: place.why, addedAt: now };
      return list.change(() => [entry, ...others]);
    },
    remove(id: string): void {
      list.change((items) => (items.some((e) => e.id === id) ? items.filter((e) => e.id !== id) : items));
    },
  };
}

/** Places by city, the city with the newest heart first. */
export function placesByCity(items: readonly PlaceEntry[]): { city: string; places: PlaceEntry[] }[] {
  const sorted = [...items].sort((a, b) => b.addedAt - a.addedAt);
  const cities = [...new Set(sorted.map((e) => e.city))];
  return cities.map((city) => ({ city, places: sorted.filter((e) => e.city === city) }));
}

/** The hearted places of a plan the agent has to keep: main picks first, as many as it accepts. */
export function keptInPlan(plan: Plan, hearted: ReadonlySet<string>): string[] {
  const places = plan.sections.flatMap((s) => s.places).filter((p) => hearted.has(p.id));
  return [...places.filter((p) => p.isMain), ...places.filter((p) => !p.isMain)].slice(0, MAX_PINS).map((p) => p.id);
}

export const placeLibrary = createPlaceLibrary();
