import type { BookingLink, BookingWish } from "@/lib/booking/types";

/** Places where a table is something you book. Matched on Google's category label. */
const BOOKABLE_CATEGORY = /restaurant|bar\b|bars\b|caf[eé]|bistro|brasserie|pub\b|grill|pizz|sushi|steak|kitchen|diner|eatery|tavern|wine|trattoria|osteria|beer|brew/i;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ZONE = "Europe/Zurich";
const DEFAULT_PARTY = 2;
const MAX_PARTY = 20;
const DAYS_IN_WEEK = 7;

export function isBookable(place: { category: string | null; websiteUri: string | null }): boolean {
  return Boolean(place.websiteUri) && place.category !== null && BOOKABLE_CATEGORY.test(place.category);
}

/** Calendar date and weekday in Zurich for a moment in time. */
function zurichDay(now: Date): { iso: string; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", weekday: "long" }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { iso: `${get("year")}-${get("month")}-${get("day")}`, weekday: WEEKDAYS.indexOf(get("weekday").toLowerCase() as (typeof WEEKDAYS)[number]) };
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The coming date for the plan's weekday, today included. Anything else means today. */
export function nextDateFor(dayName: string, now: Date): string {
  const today = zurichDay(now);
  const wanted = WEEKDAYS.indexOf(dayName.trim().toLowerCase() as (typeof WEEKDAYS)[number]);
  if (wanted === -1 || today.weekday === -1) return today.iso;
  return addDays(today.iso, (wanted - today.weekday + DAYS_IN_WEEK) % DAYS_IN_WEEK);
}

export function wishFor(place: { plannedTime: string | null }, dayName: string, size: number | null, now: Date): BookingWish {
  const partySize = size !== null && Number.isInteger(size) && size >= 1 ? Math.min(size, MAX_PARTY) : DEFAULT_PARTY;
  const time = place.plannedTime !== null && CLOCK_TIME.test(place.plannedTime) ? place.plannedTime : null;
  return { date: nextDateFor(dayName, now), time, partySize };
}

/** "Saturday 5 Dec" */
export function formatWishDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(date);
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(date);
  return `${weekday} ${date.getUTCDate()} ${month}`;
}

/** What the Reserve panel says. It only promises what the link really sets. */
export function panelText(link: BookingLink, wish: BookingWish): string {
  if (link.provider === "none" || (!link.url && !link.contactHref)) return "No online booking found on their website.";
  if (link.provider === "contact" || !link.url) return "No online booking on their website. They take bookings by phone or email.";
  const when = formatWishDate(wish.date);
  const people = `${wish.partySize} ${wish.partySize === 1 ? "person" : "people"}`;
  if (link.prefilled.includes("date") && link.prefilled.includes("partySize")) {
    return `Books through ${link.label}. This opens the restaurant's own booking page for ${when}, ${people}. You choose the time and confirm there.`;
  }
  if (link.prefilled.includes("date")) {
    return `Books through ${link.label}. This opens the restaurant's own booking page for ${when}. You choose the party size and time and confirm there.`;
  }
  return `Books through ${link.label}. This opens their booking page. You fill in the details there.`;
}
