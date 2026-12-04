import { z } from "zod";
import { toCityId } from "./cities";
import { BUDGET, DISTANCE, ENERGY, WEEKDAY, WHEN, WHO, type When } from "./types";

export const planRequestSchema = z.object({
  request: z.string().trim().min(3).max(500),
  // Only cities from the picker list; anything else becomes Zurich.
  location: z.string().max(80).optional().transform(toCityId),
  context: z
    .object({
      who: z.enum(WHO).nullable().default(null),
      size: z.number().int().min(1).max(20).nullable().default(null),
      budget: z.enum(BUDGET).nullable().default(null),
      budgetChf: z.number().int().min(1).max(2000).nullable().optional(),
      when: z.enum(WHEN).nullable().default(null),
      distance: z.enum(DISTANCE).nullable().default(null),
      energy: z.enum(ENERGY).nullable().default(null),
    })
    .default({ who: null, size: null, budget: null, when: null, distance: null, energy: null }),
  previousSearchId: z.string().uuid().optional(),
  pinnedPlaceIds: z.array(z.string().min(1).max(200)).max(6).optional(),
});

export type ValidPlanRequest = z.infer<typeof planRequestSchema>;

const TIME_ZONE = "Europe/Zurich";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Weekday (Sunday = 0) and readable date in Zurich time. */
export function localDay(now: Date): { jsDay: number; label: string } {
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, weekday: "long" }).format(now);
  return { jsDay: WEEKDAYS.indexOf(weekday), label };
}

/** The weekday the plan happens on, so we show the right opening hours. */
export function plannedJsDay(when: When | null, now: Date): number {
  const today = localDay(now).jsDay;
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
