import type { PlanPlace, PlanSection } from "@/lib/plan/types";
import { isBookable } from "@/lib/booking/wish";

/** The bookable main picks of a plan, in plan order. Alternatives are not listed: they are not part of the evening. */
export function bookableMainPicks(sections: readonly PlanSection[]): PlanPlace[] {
  return sections.flatMap((section) => section.places.slice(0, 1)).filter(isBookable);
}

/** "12:45 · Restaurant name", or just the name when the plan has no time for the stop. */
export function bookLine(place: Pick<PlanPlace, "name" | "plannedTime">): string {
  return place.plannedTime ? `${place.plannedTime} · ${place.name}` : place.name;
}

export function bookHeading(count: number): string {
  return count === 1 ? "Book this" : "Book these";
}
