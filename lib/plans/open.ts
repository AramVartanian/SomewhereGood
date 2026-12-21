import "server-only";
import type { StoredSearch } from "@/lib/agent/loop";
import { isFixtureMode } from "@/lib/env";
import { getPlace } from "@/lib/places/client";
import { getFixturePlace } from "@/lib/plan/fixturePlaces";
import { addLegs, routeStops } from "@/lib/plan/legs";
import { loadSearch, saveSearch } from "@/lib/plan/store";
import type { Plan } from "@/lib/plan/types";
import { allowShareLookups } from "@/lib/ratelimit";
import { computeLeg, departureFor, fallbackLeg, type LegRequest } from "@/lib/routes/client";
import type { RouteLeg } from "@/lib/routes/types";
import { hydrateShare, skeletonPlaceIds } from "@/lib/share/hydrate";
import { LookupBudgetUsedUp, placesFor, type AllowLookups, type FetchPlace } from "@/lib/share/load";
import { loadStoredPlan } from "./store";
import type { StoredPlan, StoredVersion } from "./types";

export interface OpenDeps {
  fetchPlace: FetchPlace;
  allowLookups: AllowLookups;
  computeLeg: (req: LegRequest) => Promise<RouteLeg>;
  now: () => Date;
}

export type VersionResult = { status: "ok"; search: StoredSearch } | { status: "missing" } | { status: "limited" };

function liveDeps(): OpenDeps {
  const fixture = isFixtureMode();
  return {
    fetchPlace: fixture ? getFixturePlace : getPlace,
    allowLookups: allowShareLookups,
    computeLeg: fixture ? async (req) => fallbackLeg(req.fromPlaceId, req.toPlaceId, req.from, req.to) : computeLeg,
    now: () => new Date(),
  };
}

/** Routes are not kept either; without budget for them the plan simply has none. */
async function withLegs(plan: Plan, deps: OpenDeps): Promise<Plan> {
  const legCount = routeStops(plan).length - 1;
  if (legCount < 1 || !(await deps.allowLookups(legCount))) return plan;
  const now = deps.now();
  return addLegs(plan, deps.computeLeg, (day, time) => departureFor(day, time, now, plan.timeZone));
}

/**
 * A version with Google's current content: as it was planned within the hour,
 * otherwise filled again from the kept text and place ids. A refilled version
 * goes back into the one hour store, so changing, sharing and reserving work.
 */
export async function openVersion(plan: StoredPlan, version: StoredVersion, deps: OpenDeps = liveDeps()): Promise<VersionResult> {
  const recent = await loadSearch(version.searchId);
  if (recent) return { status: "ok", search: recent };
  try {
    const places = await placesFor(skeletonPlaceIds(version.skeleton), deps.fetchPlace, deps.allowLookups);
    const hydrated = hydrateShare(version.searchId, version.skeleton, places, deps.now());
    if (hydrated.sections.length === 0) return { status: "missing" };
    const full: Plan = {
      ...hydrated,
      request: plan.request,
      needs: version.needs,
      reply: version.reply,
      followUps: version.followUps,
      ...(version.date ? { date: version.date } : {}),
      agent: { steps: version.steps, placesChecked: version.placesChecked },
    };
    const search: StoredSearch = { request: plan.request, location: plan.location, plan: await withLegs(full, deps), places, walkLimit: version.walkLimit };
    await saveSearch(version.searchId, search);
    return { status: "ok", search };
  } catch (error: unknown) {
    if (error instanceof LookupBudgetUsedUp) return { status: "limited" };
    throw error;
  }
}

/** The search behind a version: from the one hour store, else filled again from the plan it belongs to. */
export async function findSearch(searchId: string, planId: string | undefined, deps?: OpenDeps): Promise<StoredSearch | null> {
  const recent = await loadSearch(searchId);
  if (recent || !planId) return recent;
  const plan = await loadStoredPlan(planId);
  const version = plan?.versions.find((v) => v.searchId === searchId);
  if (!plan || !version) return null;
  const result = await openVersion(plan, version, deps);
  return result.status === "ok" ? result.search : null;
}
