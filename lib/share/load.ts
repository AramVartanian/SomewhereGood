import "server-only";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";
import { hydrateShare, skeletonPlaceIds } from "./hydrate";
import { loadShare, loadSharePlaces, saveSharePlaces } from "./store";
import type { ShareSkeleton } from "./types";

export type FetchPlace = (placeId: string) => Promise<PlaceRecord | null>;

export class SharePlacesUnavailableError extends Error {
  constructor() {
    super("No place of the share could be fetched");
    this.name = "SharePlacesUnavailableError";
  }
}

/**
 * Google's content for every place of a share: from the one hour cache, else
 * fetched by id. A partial result after a failed call is shown but not cached,
 * so the next visitor tries again. Throws when every call failed.
 */
async function placesFor(id: string, skeleton: ShareSkeleton, fetchPlace: FetchPlace): Promise<PlaceRecord[]> {
  const cached = await loadSharePlaces(id);
  if (cached) return cached;

  const ids = skeletonPlaceIds(skeleton);
  const results = await Promise.allSettled(ids.map((placeId) => fetchPlace(placeId)));
  const places = results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) {
    console.error("share place lookup failed", { failed, total: ids.length });
    if (failed === ids.length) throw new SharePlacesUnavailableError();
    return places;
  }
  await saveSharePlaces(id, places);
  return places;
}

/** The plan behind a share id, filled with current place content; null when unknown or nothing is left. */
export async function loadSharedPlan(id: string, now: Date, fetchPlace: FetchPlace): Promise<Plan | null> {
  const skeleton = await loadShare(id);
  if (!skeleton) return null;
  const plan = hydrateShare(id, skeleton, await placesFor(id, skeleton, fetchPlace), now);
  return plan.sections.length > 0 ? plan : null;
}
