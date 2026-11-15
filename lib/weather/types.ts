import type { WeatherKind } from "@/lib/plan/types";

/** One part of a forecast day: daytime (about 7 to 19) or evening and night. */
export interface ForecastPart {
  /** Google's own wording, e.g. "Light rain". */
  condition: string;
  kind: WeatherKind;
  rainPercent: number | null;
}

export interface DayForecast {
  /** ISO date in the location's time zone, e.g. "2026-11-21". */
  date: string;
  /** Sunday = 0, like Date.getDay(). */
  jsDay: number;
  day: ForecastPart | null;
  evening: ForecastPart | null;
  minC: number | null;
  maxC: number | null;
}
