/** What the pages of the multi-page slots site can trust from their query string. */
import { isOfferedDate, slotsFor, type Slot } from "@/lib/booking/practice/availability";
import { parseDate, parseParty, parseTime, type RawSearchParams } from "@/lib/booking/practice/params";

const SITE = "slots";

export interface SlotsTable {
  partySize: number;
  date: string;
  /** Every time of that day; never empty. */
  slots: Slot[];
}

/** Party and date from the query string, or null when either is missing, not offered or a closed day. */
export function readTable(params: RawSearchParams, seed: number, today: string): SlotsTable | null {
  const partySize = parseParty(params);
  const date = parseDate(params);
  if (partySize === null || date === null || !isOfferedDate(today, date)) return null;
  const slots = slotsFor(SITE, seed, date, partySize);
  return slots.length === 0 ? null : { partySize, date, slots };
}

/** The chosen time, or null when it is missing or sold out for this table. */
export function readChosenTime(params: RawSearchParams, table: SlotsTable): string | null {
  const time = parseTime(params, "time");
  return time !== null && table.slots.some((s) => s.time === time && s.available) ? time : null;
}
