import type { Plan, PlanPlace } from "@/lib/plan/types";
import type { SharePlace, ShareSkeleton } from "./types";

/** "Zürich, Switzerland" becomes "Zürich". */
export function cityLabel(location: string): string {
  return location.split(",")[0]?.trim() || location;
}

function toSharePlace(place: PlanPlace): SharePlace {
  return {
    id: place.id,
    number: place.number,
    pinLabel: place.pinLabel,
    isMain: place.isMain,
    why: place.why,
    highlight: place.highlight,
    plannedTime: place.plannedTime,
  };
}

/** Keeps only our own text and place ids; see ShareSkeleton. */
export function toSkeleton(plan: Plan): ShareSkeleton {
  return {
    version: 1,
    title: plan.title,
    dayName: plan.dayName,
    location: cityLabel(plan.location),
    sections: plan.sections.map((s) => ({ heading: s.heading, subtitle: s.subtitle, places: s.places.map(toSharePlace) })),
    timeline: plan.timeline.map((t) => ({ time: t.time, label: t.label, placeId: t.placeId, number: t.number })),
  };
}
