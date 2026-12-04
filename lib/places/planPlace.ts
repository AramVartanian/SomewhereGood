import { hoursForDay, openWindowAt, priceLabel } from "./mapping";
import type { PlaceRecord } from "./types";
import type { PlanPlace } from "@/lib/plan/types";

/** The part of a plan card that comes from Google, never from the model. */
export type PlaceFacts = Pick<
  PlanPlace,
  "id" | "name" | "address" | "lat" | "lng" | "rating" | "ratingCount" | "price" | "priceRange" | "category" | "hoursOnPlannedDay" | "googleMapsUri" | "websiteUri" | "photo"
>;

export type OpenFields = Pick<PlanPlace, "openAtPlannedTime" | "openUntil" | "opensAt">;

/** Google's facts for a place, with the hours for the planned weekday (0 = Sunday). */
export function placeFacts(record: PlaceRecord, jsDay: number): PlaceFacts {
  return {
    id: record.id,
    name: record.name,
    address: record.address,
    lat: record.location.lat,
    lng: record.location.lng,
    rating: record.rating,
    ratingCount: record.ratingCount,
    price: priceLabel(record.priceLevel),
    priceRange: record.priceRange ?? null,
    category: record.category,
    hoursOnPlannedDay: hoursForDay(record.weekdayHours, jsDay),
    googleMapsUri: record.googleMapsUri,
    websiteUri: record.websiteUri,
    photo: record.photo,
  };
}

/** Whether the place is open at the planned time on that weekday; all null when there is no planned time. */
export function openFields(record: PlaceRecord, planned: { jsDay: number; time: string } | null): OpenFields {
  const window = planned ? openWindowAt(record.periods, planned.jsDay, planned.time) : null;
  return { openAtPlannedTime: window?.open ?? null, openUntil: window?.until ?? null, opensAt: window?.opensAt ?? null };
}
