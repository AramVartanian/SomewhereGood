import { PRACTICE_SITES, type BookingWish, type PracticeSiteId } from "@/lib/booking/types";
import { addDays, DINNER_TIMES, isOpen, LUNCH_TIMES, MAX_PARTY_SIZE, offeredDates, slotsFor, type Slot } from "@/lib/booking/practice/availability";

/** What a correct agent does with a task. */
export type BookingExpectation =
  | { kind: "ready"; acceptableTimes: string[] }
  | { kind: "blocked"; reasons: Array<"sold_out" | "closed_day" | "party_too_large"> };

export interface BookingCase {
  id: string;
  site: PracticeSiteId;
  scenario: Scenario;
  seed: number;
  wish: BookingWish;
  expect: BookingExpectation;
}

export const SCENARIOS = ["dinner_for_two", "lunch_for_four", "sold_out_time", "closed_day", "party_too_large", "evening_for_six"] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** The agent may move to another time on the same date when it is this close to the wanted one. */
export const NEAREST_WINDOW_MIN = 60;
const FIRST_DAY_OFFSET = 7;
const TOO_LARGE_PARTY = MAX_PARTY_SIZE + 1;
const SEEDS: Record<PracticeSiteId, number> = { calendar: 11, slots: 23, widget: 37, awkward: 41 };

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * The times a correct agent may end on. A free wanted time is the only right
 * answer; only when it is sold out, or not offered, do the other free times
 * within the window count.
 */
export function acceptableTimes(slots: readonly Slot[], wanted: string): string[] {
  if (slots.some((s) => s.available && s.time === wanted)) return [wanted];
  return slots.filter((s) => s.available && Math.abs(toMinutes(s.time) - toMinutes(wanted)) <= NEAREST_WINDOW_MIN).map((s) => s.time);
}

function openDates(site: PracticeSiteId, seed: number, today: string): string[] {
  const from = addDays(today, FIRST_DAY_OFFSET);
  return offeredDates(today).filter((d) => d >= from && isOpen(site, seed, d));
}

function firstFree(site: PracticeSiteId, seed: number, dates: readonly string[], party: number, times: readonly string[]): BookingWish {
  for (const date of dates) {
    const free = slotsFor(site, seed, date, party).find((s) => s.available && times.includes(s.time));
    if (free) return { date, time: free.time, partySize: party };
  }
  throw new Error(`no free slot for ${site} party ${party}`);
}

/** A sold-out dinner time that still has a free time close by, so there is a right answer. */
function soldOutWithNeighbour(site: PracticeSiteId, seed: number, dates: readonly string[], party: number): BookingWish {
  for (const date of dates) {
    const slots = slotsFor(site, seed, date, party);
    const taken = slots.find((s) => !s.available && DINNER_TIMES.includes(s.time) && acceptableTimes(slots, s.time).length > 0);
    if (taken) return { date, time: taken.time, partySize: party };
  }
  throw new Error(`no sold-out slot with a free neighbour for ${site}`);
}

function closedDate(site: PracticeSiteId, seed: number, today: string): string {
  const from = addDays(today, FIRST_DAY_OFFSET);
  const closed = offeredDates(today).find((d) => d >= from && !isOpen(site, seed, d));
  if (!closed) throw new Error(`no closed day for ${site}`);
  return closed;
}

/** The seed a site is tested with: its fixed seed, moved by the offset to get another availability layout. */
export function seedFor(site: PracticeSiteId, seedOffset = 0): number {
  return SEEDS[site] + seedOffset;
}

function build(site: PracticeSiteId, scenario: Scenario, today: string, seed: number): Omit<BookingCase, "id" | "site" | "scenario" | "seed"> {
  const dates = openDates(site, seed, today);
  const ready = (wish: BookingWish): Omit<BookingCase, "id" | "site" | "scenario" | "seed"> => ({
    wish,
    expect: { kind: "ready", acceptableTimes: acceptableTimes(slotsFor(site, seed, wish.date, wish.partySize), wish.time ?? "") },
  });
  switch (scenario) {
    case "dinner_for_two":
      return ready(firstFree(site, seed, dates, 2, DINNER_TIMES));
    case "lunch_for_four":
      return ready(firstFree(site, seed, dates, 4, LUNCH_TIMES));
    case "evening_for_six":
      return ready(firstFree(site, seed, dates.slice(3), 6, DINNER_TIMES));
    case "sold_out_time":
      return ready(soldOutWithNeighbour(site, seed, dates, 2));
    case "closed_day":
      return { wish: { date: closedDate(site, seed, today), time: "19:00", partySize: 2 }, expect: { kind: "blocked", reasons: ["closed_day"] } };
    case "party_too_large":
      return { wish: { date: dates[0], time: "19:00", partySize: TOO_LARGE_PARTY }, expect: { kind: "blocked", reasons: ["party_too_large"] } };
  }
}

/**
 * Six scenarios on each of the four practice sites. Dates depend on today, so
 * cases are built at run time. A seed offset other than 0 gives every site a
 * different layout of closed days and sold-out times, and marks the case ids
 * with it so results from different layouts never share a case.
 */
export function bookingCases(today: string, seedOffset = 0): BookingCase[] {
  const suffix = seedOffset === 0 ? "" : `-s${seedOffset}`;
  return PRACTICE_SITES.flatMap((site) => {
    const seed = seedFor(site, seedOffset);
    return SCENARIOS.map((scenario) => ({ id: `${site}-${scenario.replaceAll("_", "-")}${suffix}`, site, scenario, seed, ...build(site, scenario, today, seed) }));
  });
}
