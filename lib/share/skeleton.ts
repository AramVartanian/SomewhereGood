import { cityName } from "@/lib/plan/cityName";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import type { SharePlace, ShareSkeleton } from "./types";

/** Longest model-written text a shared plan keeps, per field. Longer text is cut when saving and rejected when reading. */
export const SKELETON_LIMITS = { title: 160, heading: 160, subtitle: 240, why: 600, highlight: 200, label: 160 } as const;

function cut(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text;
}

function toSharePlace(place: PlanPlace): SharePlace {
  return {
    id: place.id,
    number: place.number,
    pinLabel: place.pinLabel,
    isMain: place.isMain,
    why: cut(place.why, SKELETON_LIMITS.why),
    highlight: place.highlight === null ? null : cut(place.highlight, SKELETON_LIMITS.highlight),
    plannedTime: place.plannedTime,
  };
}

/** Keeps only our own text and place ids; see ShareSkeleton. */
export function toSkeleton(plan: Plan): ShareSkeleton {
  return {
    version: 1,
    title: cut(plan.title, SKELETON_LIMITS.title),
    dayName: plan.dayName,
    location: cityName(plan.location),
    ...(plan.timeZone ? { timeZone: plan.timeZone } : {}),
    ...(plan.sections.some((s) => s.places.some((p) => p.inChf === false)) ? { inChf: false } : {}),
    sections: plan.sections.map((s) => ({
      heading: cut(s.heading, SKELETON_LIMITS.heading),
      subtitle: cut(s.subtitle, SKELETON_LIMITS.subtitle),
      places: s.places.map(toSharePlace),
    })),
    timeline: plan.timeline.map((t) => ({ time: t.time, label: cut(t.label, SKELETON_LIMITS.label), placeId: t.placeId, number: t.number })),
  };
}
