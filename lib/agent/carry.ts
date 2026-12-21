import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";

/**
 * Most places a change carries over from the plan before it. Without a cap, a chain of
 * changes would resend every place ever found, so each run would cost more than the last.
 */
export const MAX_CARRIED_PLACES = 40;

/** Every place id the plan shows: sections, timeline and route legs. */
export function shownPlaceIds(plan: Plan): string[] {
  const ids = [
    ...plan.sections.flatMap((s) => s.places.map((p) => p.id)),
    ...plan.timeline.map((t) => t.placeId),
    ...plan.legs.flatMap((l) => [l.fromPlaceId, l.toPlaceId]),
  ];
  return [...new Set(ids)];
}

/**
 * The places a change starts from, never more than the cap: the ones the visitor pinned,
 * then the ones the previous plan showed, then other places found before, so a change
 * can still swap in an earlier candidate.
 */
export function carriedPlaces(plan: Plan, places: readonly PlaceRecord[], pinnedIds: readonly string[] = []): PlaceRecord[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const wanted = [...new Set([...pinnedIds, ...shownPlaceIds(plan), ...places.map((p) => p.id)])];
  return wanted
    .map((id) => byId.get(id))
    .filter((p): p is PlaceRecord => p !== undefined)
    .slice(0, MAX_CARRIED_PLACES);
}
