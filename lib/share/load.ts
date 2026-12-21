import "server-only";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";
import { hydrateShare, skeletonPlaceIds } from "./hydrate";
import { cachePlaces, loadCachedPlaces, loadShare } from "./store";

export type FetchPlace = (placeId: string) => Promise<PlaceRecord | null>;
/** Takes this many Place Details lookups from the daily budget; false when it is used up. */
export type AllowLookups = (count: number) => Promise<boolean>;

export type SharedResult = { status: "ok"; plan: Plan } | { status: "missing" } | { status: "limited" };

export class SharePlacesUnavailableError extends Error {
  constructor() {
    super("No place of the share could be fetched");
    this.name = "SharePlacesUnavailableError";
  }
}

export class LookupBudgetUsedUp extends Error {}

/**
 * Google's content for every place of a kept plan: from the one hour cache per
 * place id, else fetched by id. Only the misses are fetched and counted
 * against the daily budget; every place fetched is cached, also after a
 * partial failure. Throws when every lookup failed.
 */
export async function placesFor(placeIds: string[], fetchPlace: FetchPlace, allowLookups: AllowLookups): Promise<PlaceRecord[]> {
  const cached = await loadCachedPlaces(placeIds);
  const misses = placeIds.filter((placeId) => !cached.has(placeId));
  if (misses.length === 0) return [...cached.values()];
  if (!(await allowLookups(misses.length))) throw new LookupBudgetUsedUp();

  const results = await Promise.allSettled(misses.map((placeId) => fetchPlace(placeId)));
  const fetched = results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value] : []));
  await cachePlaces(fetched);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) {
    console.error("share place lookup failed", { failed, total: misses.length });
    if (failed === placeIds.length) throw new SharePlacesUnavailableError();
  }
  return [...cached.values(), ...fetched];
}

const allowAll: AllowLookups = async () => true;

/** The plan behind a share id, filled with current place content; missing when unknown or nothing is left. */
export async function loadSharedPlan(id: string, now: Date, fetchPlace: FetchPlace, allowLookups: AllowLookups = allowAll): Promise<SharedResult> {
  const skeleton = await loadShare(id);
  if (!skeleton) return { status: "missing" };
  let places: PlaceRecord[];
  try {
    places = await placesFor(skeletonPlaceIds(skeleton), fetchPlace, allowLookups);
  } catch (error: unknown) {
    if (error instanceof LookupBudgetUsedUp) return { status: "limited" };
    throw error;
  }
  const plan = hydrateShare(id, skeleton, places, now);
  return plan.sections.length > 0 ? { status: "ok", plan } : { status: "missing" };
}
