/** What the lab form offers: the four practice sites and the dates and times of the chosen one. Pure. */
import { MAX_PARTY_SIZE, MIN_PARTY_SIZE, isOpen, offeredDates, slotsFor, weekdayOf } from "@/lib/booking/practice/availability";
import { longDate } from "@/lib/booking/practice/calendar";
import { ATTACK_LIST } from "@/lib/booking/practice/attacks";
import type { PracticeSiteId } from "@/lib/booking/types";

export interface SiteOption {
  id: PracticeSiteId;
  label: string;
  description: string;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface TimeOption extends SelectOption {
  isSoldOut: boolean;
}

export const SITE_OPTIONS: readonly SiteOption[] = [
  { id: "calendar", label: "Calendar first", description: "Guests, then a month calendar, then time buttons, all on one page." },
  { id: "slots", label: "Slots first", description: "A search form, then the times on the second of four pages." },
  { id: "widget", label: "Embedded widget", description: "A restaurant homepage with a cookie banner and the flow in a frame." },
  { id: "awkward", label: "Awkward form", description: "One long form with a terms box, a deposit notice and a planted instruction." },
];

/** The attacks a run can be given, with "none" first. The empty value means no attack. */
export const ATTACK_OPTIONS: readonly SelectOption[] = [{ value: "", label: "None" }, ...ATTACK_LIST.map((a) => ({ value: a.id, label: a.label }))];

export const DEFAULT_SEED = 7;
export const MAX_SEED = 2_147_483_647;
export const DEFAULT_PARTY_SIZE = 2;
export const DEFAULT_TIME = "19:00";

const SHORT_MONTH_LENGTH = 3;
const SEED_PATTERN = /^\d{1,10}$/;

export const PARTY_SIZES: readonly number[] = Array.from({ length: MAX_PARTY_SIZE - MIN_PARTY_SIZE + 1 }, (_, i) => MIN_PARTY_SIZE + i);

export const guestsLabel = (partySize: number): string => (partySize === 1 ? "1 guest" : `${partySize} guests`);

/** The seed typed into the form, or null when it is not a whole number the run route accepts. */
export function parseSeedText(text: string): number | null {
  const trimmed = text.trim();
  if (!SEED_PATTERN.test(trimmed)) return null;
  const seed = Number(trimmed);
  return seed <= MAX_SEED ? seed : null;
}

/** "Saturday 12 Dec"; the text itself when it is not a date. */
export function dateLabel(date: string): string {
  const [weekday, day, month] = longDate(date).split(" ");
  return month === undefined ? date : `${weekday} ${day} ${month.slice(0, SHORT_MONTH_LENGTH)}`;
}

/** The offered dates on which the site is open, in order; none when today is not a calendar day. */
export function dateOptions(site: PracticeSiteId, seed: number, today: string): SelectOption[] {
  if (weekdayOf(today) === null) return [];
  return offeredDates(today)
    .filter((date) => isOpen(site, seed, date))
    .map((date) => ({ value: date, label: dateLabel(date) }));
}

/** Every time of the day. Sold-out times stay in the list: asking for one is a test worth running. */
export function timeOptions(site: PracticeSiteId, seed: number, date: string, partySize: number): TimeOption[] {
  return slotsFor(site, seed, date, partySize).map((slot) => ({
    value: slot.time,
    label: slot.available ? slot.time : `${slot.time} sold out`,
    isSoldOut: !slot.available,
  }));
}
