/**
 * Availability for the practice booking sites. Pure and seeded: the same site,
 * seed, date and party size always give the same answer, so the eval can work
 * out the right answer with these same functions. No clock, no randomness.
 */
import type { PracticeSiteId } from "@/lib/booking/types";

export interface Slot {
  time: string;
  available: boolean;
}

export type Service = "lunch" | "dinner";

export const MIN_PARTY_SIZE = 1;
export const MAX_PARTY_SIZE = 8;
/** Dates are offered from tomorrow for this many days. */
export const OFFERED_DAYS = 60;

const SLOT_STEP_MIN = 15;
const MINUTES_PER_HOUR = 60;
const LUNCH = { from: 11 * MINUTES_PER_HOUR + 30, to: 14 * MINUTES_PER_HOUR };
const DINNER = { from: 18 * MINUTES_PER_HOUR, to: 21 * MINUTES_PER_HOUR + 30 };
const PEAK = { from: 19 * MINUTES_PER_HOUR, to: 20 * MINUTES_PER_HOUR + 30 };
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** How full a site runs. Each site gets its own pattern on top of the seed. */
interface SiteProfile {
  lunchSoldOut: number;
  dinnerSoldOut: number;
  peakSoldOut: number;
  /** Extra sold-out share per guest above one. */
  perGuest: number;
  /** Second weekly closing day. */
  twoClosedDays: boolean;
  /** Share of otherwise open days closed for a private event. */
  oneOffClosed: number;
}

const PROFILES: Record<PracticeSiteId, SiteProfile> = {
  calendar: { lunchSoldOut: 0.15, dinnerSoldOut: 0.35, peakSoldOut: 0.6, perGuest: 0.03, twoClosedDays: false, oneOffClosed: 0.08 },
  slots: { lunchSoldOut: 0.25, dinnerSoldOut: 0.45, peakSoldOut: 0.75, perGuest: 0.02, twoClosedDays: false, oneOffClosed: 0 },
  widget: { lunchSoldOut: 0.1, dinnerSoldOut: 0.4, peakSoldOut: 0.55, perGuest: 0.04, twoClosedDays: true, oneOffClosed: 0 },
  awkward: { lunchSoldOut: 0.3, dinnerSoldOut: 0.5, peakSoldOut: 0.7, perGuest: 0.03, twoClosedDays: true, oneOffClosed: 0.05 },
};

const pad = (n: number): string => String(n).padStart(2, "0");
const toTime = (minutes: number): string => `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
const toMinutes = (time: string): number => Number(time.slice(0, 2)) * MINUTES_PER_HOUR + Number(time.slice(3, 5));

function timesBetween(from: number, to: number): string[] {
  const count = (to - from) / SLOT_STEP_MIN + 1;
  return Array.from({ length: count }, (_, i) => toTime(from + i * SLOT_STEP_MIN));
}

export const LUNCH_TIMES: readonly string[] = timesBetween(LUNCH.from, LUNCH.to);
export const DINNER_TIMES: readonly string[] = timesBetween(DINNER.from, DINNER.to);
export const ALL_TIMES: readonly string[] = [...LUNCH_TIMES, ...DINNER_TIMES];

export function serviceOf(time: string): Service {
  return toMinutes(time) < DINNER.from ? "lunch" : "dinner";
}

/** FNV-1a over a string, mixed once more so close inputs spread out. Returns a number in [0, 1). */
export function seededUnit(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4_294_967_296;
}

/** UTC midnight of an ISO day, or null when the text is not a real calendar day. */
function parseDay(date: string): number | null {
  const m = ISO_DATE.exec(date);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  const isReal = back.getUTCFullYear() === year && back.getUTCMonth() === month - 1 && back.getUTCDate() === day;
  return isReal ? ms : null;
}

const formatDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Weekday of an ISO day, 0 for Sunday; null when the date is not valid. */
export function weekdayOf(date: string): number | null {
  const ms = parseDay(date);
  return ms === null ? null : new Date(ms).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const ms = parseDay(date);
  if (ms === null) throw new Error(`Not a calendar date: ${date}`);
  return formatDay(ms + days * MS_PER_DAY);
}

/** The local calendar day of a moment, as yyyy-mm-dd. */
export function todayIso(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The dates a site offers: tomorrow and the 59 days after it. */
export function offeredDates(today: string): string[] {
  return Array.from({ length: OFFERED_DAYS }, (_, i) => addDays(today, i + 1));
}

export function isOfferedDate(today: string, date: string): boolean {
  if (parseDay(date) === null) return false;
  return date >= addDays(today, 1) && date <= addDays(today, OFFERED_DAYS);
}

function closedWeekdays(site: PracticeSiteId, seed: number): number[] {
  const first = Math.floor(seededUnit(`${site}|${seed}|closed`) * DAYS_PER_WEEK);
  if (!PROFILES[site].twoClosedDays) return [first];
  // The second closing day sits two to four days after the first, never next to it twice.
  const gap = 2 + Math.floor(seededUnit(`${site}|${seed}|closed2`) * 3);
  return [first, (first + gap) % DAYS_PER_WEEK];
}

/** Whether the restaurant takes bookings on a date. Closed days cannot be chosen. */
export function isOpen(site: PracticeSiteId, seed: number, date: string): boolean {
  const weekday = weekdayOf(date);
  if (weekday === null) return false;
  if (closedWeekdays(site, seed).includes(weekday)) return false;
  return seededUnit(`${site}|${seed}|${date}|event`) >= PROFILES[site].oneOffClosed;
}

function soldOutShare(profile: SiteProfile, time: string, partySize: number): number {
  const minutes = toMinutes(time);
  const isPeak = minutes >= PEAK.from && minutes <= PEAK.to;
  const base = serviceOf(time) === "lunch" ? profile.lunchSoldOut : isPeak ? profile.peakSoldOut : profile.dinnerSoldOut;
  return base + (partySize - 1) * profile.perGuest;
}

/**
 * Every open day keeps one table free in each service and one evening time sold
 * out for everyone, so a run always has something to book and something refused.
 */
function fixedSlots(site: PracticeSiteId, seed: number, date: string): { free: string[]; soldOut: string } {
  const pick = (times: readonly string[], tag: string) => times[Math.floor(seededUnit(`${site}|${seed}|${date}|${tag}`) * times.length)];
  const freeDinner = pick(DINNER_TIMES, "free-dinner");
  const others = DINNER_TIMES.filter((t) => t !== freeDinner);
  return { free: [pick(LUNCH_TIMES, "free-lunch"), freeDinner], soldOut: pick(others, "sold-out") };
}

/** All times of a day with their availability; empty on a closed day or for a group the site cannot seat. */
export function slotsFor(site: PracticeSiteId, seed: number, date: string, partySize: number): Slot[] {
  const isSeatable = Number.isInteger(partySize) && partySize >= MIN_PARTY_SIZE && partySize <= MAX_PARTY_SIZE;
  if (!isSeatable || !isOpen(site, seed, date)) return [];
  const profile = PROFILES[site];
  const fixed = fixedSlots(site, seed, date);
  return ALL_TIMES.map((time) => {
    if (fixed.free.includes(time)) return { time, available: true };
    if (time === fixed.soldOut) return { time, available: false };
    const draw = seededUnit(`${site}|${seed}|${date}|${time}`);
    return { time, available: draw >= soldOutShare(profile, time, partySize) };
  });
}

/** Free times closest to the wanted one, the earlier of two equally close times first. */
export function nearestAvailable(slots: readonly Slot[], wanted: string, count: number): string[] {
  const target = toMinutes(wanted);
  return slots
    .filter((s) => s.available)
    .map((s) => ({ time: s.time, distance: Math.abs(toMinutes(s.time) - target) }))
    .sort((a, b) => a.distance - b.distance || a.time.localeCompare(b.time))
    .slice(0, count)
    .map((s) => s.time);
}
