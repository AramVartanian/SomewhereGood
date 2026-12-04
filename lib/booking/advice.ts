import type { PlanPlace } from "@/lib/plan/types";
import { isBookable } from "@/lib/booking/wish";

const BIG_GROUP = 6;
const POPULAR_RATING = 4.5;
const POPULAR_REVIEWS = 500;
const EVENING_FROM_MINUTES = 18 * 60;
const BUSY_DAYS = ["friday", "saturday"];
const CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isWellReviewed(place: PlanPlace): boolean {
  return place.rating !== null && place.ratingCount !== null && place.rating >= POPULAR_RATING && place.ratingCount >= POPULAR_REVIEWS;
}

function isEveningTime(time: string | null): boolean {
  const match = time === null ? null : CLOCK_TIME.exec(time);
  return match !== null && Number(match[1]) * 60 + Number(match[2]) >= EVENING_FROM_MINUTES;
}

/** "saturday" becomes "Saturday"; null when the day is not a busy one. */
function busyDayName(dayName: string): string | null {
  const day = dayName.trim().toLowerCase();
  return BUSY_DAYS.includes(day) ? day.charAt(0).toUpperCase() + day.slice(1) : null;
}

/**
 * A short reason to book ahead, or null when there is none worth saying.
 * It only gives the reason (group size, a popular place at a busy hour) and never claims to know availability.
 */
export function bookAhead(place: PlanPlace, dayName: string, partySize: number | null): string | null {
  if (!isBookable(place)) return null;
  const isBigGroup = partySize !== null && Number.isInteger(partySize) && partySize >= BIG_GROUP;
  const busyDay = busyDayName(dayName);
  const isPopularEvening = busyDay !== null && isWellReviewed(place) && isEveningTime(place.plannedTime);
  if (isBigGroup && isPopularEvening) return `Popular on a ${busyDay} evening, and for ${partySize} people: book ahead.`;
  if (isBigGroup) return `For ${partySize} people, book ahead.`;
  if (isPopularEvening) return `Popular on a ${busyDay} evening: book ahead.`;
  return null;
}
