import type { LegRequest } from "@/lib/routes/client";
import type { RouteLeg } from "@/lib/routes/types";
import type { Plan } from "./types";

type ComputeLeg = (req: LegRequest) => Promise<RouteLeg>;
type Departure = (dayName: string, time: string) => string | null;

/** A stop on the route; time is null when the plan gave no timeline. */
export interface RouteStop {
  placeId: string;
  time: string | null;
}

const MIN_ROUTE_STOPS = 2;
/** Multi-day plans have one section per day ("Day 1: ..."); a line across days would mean nothing. */
const DAY_HEADING = /^\s*day\s*\d+/i;

/**
 * The stops the route connects, in order: the timeline when the plan has one,
 * otherwise the main pick of each section, so every plan with two or more
 * stops in one day gets a route.
 */
export function routeStops(plan: Plan): RouteStop[] {
  if (plan.timeline.length >= MIN_ROUTE_STOPS) return plan.timeline.map((t) => ({ placeId: t.placeId, time: t.time }));
  if (plan.sections.some((s) => DAY_HEADING.test(s.heading))) return [];
  const mains = plan.sections.flatMap((s) => s.places.filter((p) => p.isMain).slice(0, 1));
  return mains.length >= MIN_ROUTE_STOPS ? mains.map((p) => ({ placeId: p.id, time: null })) : [];
}

/**
 * Routes between consecutive stops. Multi-day trips and single stops get no
 * legs. Routing never fails a plan: computeLeg falls back to the
 * straight-line estimate.
 */
export async function addLegs(plan: Plan, computeLeg: ComputeLeg, departure: Departure): Promise<Plan> {
  const stops = routeStops(plan);
  if (stops.length < MIN_ROUTE_STOPS) return plan;
  const coords = new Map(plan.sections.flatMap((s) => s.places).map((p) => [p.id, { lat: p.lat, lng: p.lng }]));

  const requests = stops.slice(1).flatMap((stop, i) => {
    const prev = stops[i];
    const from = coords.get(prev.placeId);
    const to = coords.get(stop.placeId);
    if (!from || !to) return [];
    const departureTime = prev.time ? departure(plan.dayName, prev.time) : null;
    return [{ fromPlaceId: prev.placeId, toPlaceId: stop.placeId, from, to, departureTime }];
  });

  const legs = await Promise.all(requests.map((req) => computeLeg(req)));
  const minutesByStop = new Map(legs.map((l) => [l.toPlaceId, l.minutes]));
  return {
    ...plan,
    legs,
    timeline: plan.timeline.map((t) => ({ ...t, minutesFromPrevious: minutesByStop.get(t.placeId) ?? t.minutesFromPrevious })),
  };
}
