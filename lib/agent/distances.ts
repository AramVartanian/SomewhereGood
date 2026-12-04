import { walkingMinutes } from "@/lib/geo";
import type { LatLng } from "@/lib/places/types";

/** A place as the model knows it: its short ref and where it is. */
export interface RefPlace {
  ref: string;
  location: LatLng;
}

/** Same cut-off as the routes: a longer trip goes by tram or bus, so walking minutes mean nothing there. */
export const WALK_HINT_MAX_MINUTES = 20;

const HEADER = `Walking minutes between the places found so far, estimated from their coordinates (real routes are often a minute or two longer). Pairs that are not listed are more than ${WALK_HINT_MAX_MINUTES} minutes apart on foot and go by tram or bus.`;
const NO_PAIRS = "No two of these places are within walking distance of each other.";

/**
 * Tells the model how far apart its candidate stops are, so it can respect a
 * walking or travel limit while it chooses. Computed on the server from the
 * coordinates Google already returned: no extra lookup. Each pair is listed
 * once, on the line of the place that was found later. Null when there is
 * nothing new to say.
 */
export function walkHints(known: readonly RefPlace[], added: readonly RefPlace[]): string | null {
  if (added.length === 0 || known.length + added.length < 2) return null;
  const lines = added.flatMap((place, index) => {
    const earlier = [...known, ...added.slice(0, index)];
    const near = earlier
      .map((other) => ({ ref: other.ref, minutes: walkingMinutes(other.location, place.location) }))
      .filter((pair) => pair.minutes <= WALK_HINT_MAX_MINUTES);
    return near.length > 0 ? [`${place.ref}: ${near.map((pair) => `${pair.ref} ${pair.minutes}`).join(", ")}`] : [];
  });
  return `${HEADER}\n${lines.length > 0 ? lines.join("\n") : NO_PAIRS}`;
}
