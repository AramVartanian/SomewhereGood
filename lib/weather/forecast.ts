import { z } from "zod";
import type { PlanWeather, WeatherKind } from "@/lib/plan/types";
import type { DayForecast, ForecastPart } from "./types";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** A plan starting at or after this hour reads the evening forecast. */
const EVENING_FROM_HOUR = 18;

const partSchema = z
  .object({
    weatherCondition: z.object({ type: z.string().optional(), description: z.object({ text: z.string() }).optional() }).optional(),
    precipitation: z.object({ probability: z.object({ percent: z.number().optional() }).optional() }).optional(),
  })
  .optional();

const degreesSchema = z.object({ degrees: z.number().optional() }).optional();

const daySchema = z.object({
  displayDate: z.object({ year: z.number(), month: z.number(), day: z.number() }),
  daytimeForecast: partSchema,
  nighttimeForecast: partSchema,
  minTemperature: degreesSchema,
  maxTemperature: degreesSchema,
});

const responseSchema = z.object({ forecastDays: z.array(z.unknown()).optional() });

/** Maps Google's condition types (e.g. LIGHT_RAIN_SHOWERS) to the few kinds the UI draws. */
export function weatherKind(type: string | undefined): WeatherKind {
  const t = (type ?? "").toUpperCase();
  if (t.includes("THUNDER")) return "storm";
  if (t.includes("SNOW") || t.includes("HAIL")) return "snow";
  if (t.includes("RAIN") || t.includes("SHOWER")) return "rain";
  if (t.includes("WIND")) return "wind";
  if (t === "CLEAR") return "clear";
  if (t === "MOSTLY_CLEAR" || t === "PARTLY_CLOUDY") return "partly";
  return "cloudy";
}

function toPart(part: z.infer<typeof partSchema>): ForecastPart | null {
  const condition = part?.weatherCondition?.description?.text;
  if (!condition) return null;
  const percent = part?.precipitation?.probability?.percent;
  return { condition, kind: weatherKind(part?.weatherCondition?.type), rainPercent: typeof percent === "number" ? percent : null };
}

function round(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

/** Reads a days:lookup response. Days that do not parse are skipped, never thrown. */
export function parseForecastDays(json: unknown): DayForecast[] {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) return [];
  return (parsed.data.forecastDays ?? []).flatMap((raw): DayForecast[] => {
    const day = daySchema.safeParse(raw);
    if (!day.success) return [];
    const { year, month, day: dom } = day.data.displayDate;
    const date = new Date(Date.UTC(year, month - 1, dom));
    return [
      {
        date: date.toISOString().slice(0, 10),
        jsDay: date.getUTCDay(),
        day: toPart(day.data.daytimeForecast),
        evening: toPart(day.data.nighttimeForecast),
        minC: round(day.data.minTemperature?.degrees),
        maxC: round(day.data.maxTemperature?.degrees),
      },
    ];
  });
}

function describePart(label: string, part: ForecastPart | null): string | null {
  if (!part) return null;
  return part.rainPercent === null ? `${label} ${part.condition}` : `${label} ${part.condition} (${part.rainPercent}% chance of rain)`;
}

function dateLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
}

/** Compact lines for the model, one per day. Null when there is no forecast. */
export function forecastForPrompt(days: DayForecast[]): string | null {
  if (days.length === 0) return null;
  return days
    .map((d) => {
      const temps = d.minC !== null && d.maxC !== null ? `${d.minC} to ${d.maxC}°C` : null;
      const parts = [describePart("daytime", d.day), describePart("evening", d.evening), temps].filter(Boolean);
      return `- ${dateLabel(d.date)}: ${parts.join(", ")}`;
    })
    .join("\n");
}

function startsInEvening(startTime: string | null): boolean {
  const hour = Number.parseInt((startTime ?? "").split(":")[0] ?? "", 10);
  return Number.isFinite(hour) && hour >= EVENING_FROM_HOUR;
}

/** The forecast for the plan's day (the first upcoming day with that weekday), or null. */
export function weatherForPlan(days: DayForecast[], dayName: string, startTime: string | null): PlanWeather | null {
  const day = days.find((d) => WEEKDAYS[d.jsDay] === dayName);
  if (!day) return null;
  const evening = startsInEvening(startTime);
  const part = (evening ? day.evening : day.day) ?? day.day ?? day.evening;
  if (!part) return null;
  return {
    dayName,
    part: evening && day.evening ? "evening" : "day",
    condition: part.condition,
    kind: part.kind,
    rainPercent: part.rainPercent,
    minC: day.minC,
    maxC: day.maxC,
  };
}
