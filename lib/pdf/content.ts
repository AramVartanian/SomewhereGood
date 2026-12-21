import { formatWishDate } from "@/lib/booking/wish";
import { cityName } from "@/lib/plan/cityName";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import { describeLeg } from "@/lib/routes/describe";

/** What the PDF says, apart from how it looks. */

export interface PdfStop {
  time: string | null;
  number: number;
  name: string;
  label: string;
  address: string;
  why: string;
  hours: string | null;
  isBooked: boolean;
  mapsUrl: string;
  websiteUrl: string | null;
  /** How to get here from the stop before. */
  travel: string | null;
  alternatives: { name: string; mapsUrl: string }[];
}

export interface PdfContent {
  title: string;
  /** "Saturday 26 Dec, Zurich" */
  when: string;
  stops: PdfStop[];
}

function hoursOf(place: PlanPlace): string | null {
  if (place.openAtPlannedTime === false) return `Closed at ${place.plannedTime}${place.opensAt ? `, opens ${place.opensAt}` : ""}`;
  return place.openAtPlannedTime && place.openUntil ? `Open until ${place.openUntil}` : null;
}

function travelTo(plan: Plan, placeId: string, minutes: number | null): string | null {
  const leg = plan.legs.find((l) => l.toPlaceId === placeId);
  if (leg) return describeLeg(leg);
  return minutes === null ? null : `About ${minutes} min on foot`;
}

/** The main stops in the order of the day, each with its alternatives. */
export function pdfContent(plan: Plan, booked: readonly string[]): PdfContent {
  const mains = plan.sections.flatMap((section) => section.places.slice(0, 1).map((place) => ({ place, section })));
  const order = new Map(plan.timeline.map((stop, i) => [stop.placeId, i]));
  const sorted = [...mains].sort((a, b) => (order.get(a.place.id) ?? mains.length) - (order.get(b.place.id) ?? mains.length));
  const stops = sorted.map(({ place, section }): PdfStop => {
    const step = plan.timeline.find((stop) => stop.placeId === place.id);
    return {
      time: step?.time ?? place.plannedTime,
      number: place.number,
      name: place.name,
      label: step?.label ?? section.heading,
      address: place.address,
      why: place.why,
      hours: hoursOf(place),
      isBooked: booked.includes(place.id),
      mapsUrl: place.googleMapsUri,
      websiteUrl: place.websiteUri,
      travel: travelTo(plan, place.id, step?.minutesFromPrevious ?? null),
      alternatives: section.places.slice(1).map((alt) => ({ name: alt.name, mapsUrl: alt.googleMapsUri })),
    };
  });
  return { title: plan.title, when: `${plan.date ? formatWishDate(plan.date) : plan.dayName}, ${cityName(plan.location)}`, stops };
}
