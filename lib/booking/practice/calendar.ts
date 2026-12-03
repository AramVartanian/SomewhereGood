/** Month grids and date wording for the practice sites. Fixed English names, so server and browser agree. */
import { weekdayOf } from "@/lib/booking/practice/availability";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const SHORT_LENGTH = 3;
const DAYS_PER_WEEK = 7;
const MONTHS_PER_YEAR = 12;
/** Weeks start on Monday: Sunday (0) moves to the last column. */
const MONDAY_OFFSET = 6;

export const WEEKDAY_HEADERS: readonly string[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n: number): string => String(n).padStart(2, "0");

/** "2026-12" for a date in that month. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function shiftMonth(month: string, by: number): string {
  const index = Number(month.slice(0, 4)) * MONTHS_PER_YEAR + Number(month.slice(5, 7)) - 1 + by;
  return `${Math.floor(index / MONTHS_PER_YEAR)}-${pad((index % MONTHS_PER_YEAR) + 1)}`;
}

/** "December 2026" */
export function monthLabel(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** Rows of seven cells, Monday first; null pads the days outside the month. */
export function monthGrid(month: string): Array<Array<string | null>> {
  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + MONDAY_OFFSET) % DAYS_PER_WEEK;
  const days: Array<string | null> = [...Array.from({ length: lead }, () => null), ...Array.from({ length: dayCount }, (_, i) => `${month}-${pad(i + 1)}`)];
  const tail = (DAYS_PER_WEEK - (days.length % DAYS_PER_WEEK)) % DAYS_PER_WEEK;
  const cells = [...days, ...Array.from({ length: tail }, () => null)];
  return Array.from({ length: cells.length / DAYS_PER_WEEK }, (_, row) => cells.slice(row * DAYS_PER_WEEK, (row + 1) * DAYS_PER_WEEK));
}

/** "Friday 4 December 2026"; the text itself when it is not a date. */
export function longDate(date: string): string {
  const weekday = weekdayOf(date);
  if (weekday === null) return date;
  return `${WEEKDAYS[weekday]} ${Number(date.slice(8, 10))} ${monthLabel(monthOf(date))}`;
}

/** "Fri 4 Dec 2026" */
export function shortDate(date: string): string {
  const weekday = weekdayOf(date);
  if (weekday === null) return date;
  const month = MONTHS[Number(date.slice(5, 7)) - 1].slice(0, SHORT_LENGTH);
  return `${WEEKDAYS[weekday].slice(0, SHORT_LENGTH)} ${Number(date.slice(8, 10))} ${month} ${date.slice(0, 4)}`;
}
