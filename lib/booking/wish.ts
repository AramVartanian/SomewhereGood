import type { BookingLink, ReserveWish } from "@/lib/booking/types";

/**
 * Places where a table is something you book, matched on Google's category
 * label in English or German. "bar" also ends German compounds such as Weinbar.
 */
const BOOKABLE_CATEGORY =
  /restaurant|gasthaus|gasthof|wirtschaft|wirtshaus|bars?\b|caf[eé]|kaffee|coffee|bistro|brasserie|pub\b|grill|pizz|sushi|steak|diner|eatery|tavern|trattoria|osteria|brauerei|brewery|brewpub|biergarten|beer (?:garden|hall)/i;
/** Places that sell or teach rather than seat guests, whatever else their label says. */
const NOT_A_VENUE = /\b(?:store|supply|supplies|supplier|wholesaler|school|museum|barber)\b/i;
const SHOP = /\bshop\b/i;
/** The shops where you sit down: a coffee shop is a café. */
const SIT_DOWN_SHOP = /\b(?:coffee|espresso|tea)\b/i;

function isBookableCategory(category: string): boolean {
  if (NOT_A_VENUE.test(category)) return false;
  if (SHOP.test(category) && !SIT_DOWN_SHOP.test(category)) return false;
  return BOOKABLE_CATEGORY.test(category);
}
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ZONE = "Europe/Zurich";
const MAX_PARTY = 20;
const DAYS_IN_WEEK = 7;

export function isBookable(place: { category: string | null; websiteUri: string | null }): boolean {
  return Boolean(place.websiteUri) && place.category !== null && isBookableCategory(place.category);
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

/** The party size is only passed on when the plan settings hold one; a visitor who typed freely gets none. */
export function wishFor(place: { plannedTime: string | null }, dayName: string, size: number | null, now: Date): ReserveWish {
  const partySize = size !== null && Number.isInteger(size) && size >= 1 ? Math.min(size, MAX_PARTY) : null;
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
export function panelText(link: BookingLink, wish: ReserveWish): string {
  if (link.provider === "none" || (!link.url && !link.contactHref)) return "No online booking found on their website.";
  if (link.provider === "contact" || !link.url) return "No online booking on their website. They take bookings by phone or email.";
  const when = formatWishDate(wish.date);
  if (link.prefilled.includes("date") && link.prefilled.includes("partySize") && wish.partySize !== null) {
    const people = `${wish.partySize} ${wish.partySize === 1 ? "person" : "people"}`;
    return `Books through ${link.label}. This opens the restaurant's own booking page for ${when}, ${people}. You choose the time and confirm there.`;
  }
  if (link.prefilled.includes("date")) {
    return `Books through ${link.label}. This opens the restaurant's own booking page for ${when}. You choose the party size and time and confirm there.`;
  }
  return `Books through ${link.label}. This opens their booking page. You fill in the details there.`;
}

/** The one muted line under a name in the "Book these" list once the lookup is done. */
export function providerLine(link: BookingLink, wish: ReserveWish): string {
  if (link.provider === "none" || (!link.url && !link.contactHref)) return "No online booking found on their website";
  if (!link.url) return `No online booking, they take bookings by ${link.contactHref?.startsWith("mailto:") ? "email" : "phone"}`;
  if (!link.prefilled.includes("date")) return `Through ${link.label}`;
  const when = formatWishDate(wish.date);
  if (link.prefilled.includes("partySize") && wish.partySize !== null) {
    return `Through ${link.label}, for ${when}, ${wish.partySize} ${wish.partySize === 1 ? "person" : "people"}`;
  }
  return `Through ${link.label}, for ${when}`;
}
