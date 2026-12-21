import { WEEKDAY, type When } from "./types";

export const DEFAULT_TIME_ZONE = "Europe/Zurich";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A time zone name the runtime can use, or undefined. */
export function safeTimeZone(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value;
  } catch {
    return undefined;
  }
}

/** Weekday (Sunday = 0) and readable date on the city's own clock. */
export function localDay(now: Date, timeZone: string = DEFAULT_TIME_ZONE): { jsDay: number; label: string } {
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "long" }).format(now);
  return { jsDay: WEEKDAYS.indexOf(weekday), label };
}

/** The weekday the plan happens on, so we show the right opening hours. */
export function plannedJsDay(when: When | null, now: Date, timeZone?: string): number {
  const today = localDay(now, timeZone).jsDay;
  if (when === "tomorrow") return (today + 1) % 7;
  // "This weekend" always means Saturday (next Saturday when today is Sunday).
  if (when === "weekend") return 6;
  const weekday = WEEKDAY.findIndex((d) => d === when);
  // WEEKDAY starts on Monday; JS days start on Sunday.
  if (weekday >= 0) return (weekday + 1) % 7;
  return today;
}

export function weekdayName(jsDay: number): string {
  return WEEKDAYS[jsDay];
}

/** The WEEKDAY value for a JS day (Sunday = 0). */
export function weekdayValue(jsDay: number): (typeof WEEKDAY)[number] {
  return WEEKDAY[(jsDay + 6) % 7];
}
