import type { LegRequest } from "@/lib/routes/client";
import type { RouteLeg } from "@/lib/routes/types";
import type { Plan } from "./types";

type ComputeLeg = (req: LegRequest) => Promise<RouteLeg>;
type Departure = (dayName: string, time: string) => string | null;

/**
 * Routes between consecutive timeline stops. Plans without a timeline
 * (multi-day trips, single stops) get no legs. Routing never fails a plan:
 * computeLeg falls back to the straight-line estimate.
 */
export async function addLegs(plan: Plan, computeLeg: ComputeLeg, departure: Departure): Promise<Plan> {
  if (plan.timeline.length < 2) return plan;
  const coords = new Map(plan.sections.flatMap((s) => s.places).map((p) => [p.id, { lat: p.lat, lng: p.lng }]));

  const requests = plan.timeline.slice(1).flatMap((stop, i) => {
    const prev = plan.timeline[i];
    const from = coords.get(prev.placeId);
    const to = coords.get(stop.placeId);
    if (!from || !to) return [];
    return [{ fromPlaceId: prev.placeId, toPlaceId: stop.placeId, from, to, departureTime: departure(plan.dayName, prev.time) }];
  });

  const legs = await Promise.all(requests.map((req) => computeLeg(req)));
  const minutesByStop = new Map(legs.map((l) => [l.toPlaceId, l.minutes]));
  return {
    ...plan,
    legs,
    timeline: plan.timeline.map((t) => ({ ...t, minutesFromPrevious: minutesByStop.get(t.placeId) ?? t.minutesFromPrevious })),
  };
}
