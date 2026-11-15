import type { PlanWeather } from "@/lib/plan/types";

/** Below this chance, rain is noise, so we leave the number out. */
const SHOW_RAIN_FROM_PERCENT = 20;

function temperature(w: PlanWeather): string | null {
  if (w.minC === null || w.maxC === null) return null;
  return w.minC === w.maxC ? `${w.maxC}°` : `${w.minC}–${w.maxC}°`;
}

/** Text for the forecast line on a plan, e.g. "4–9° · Light rain, 60%". */
export function weatherText(w: PlanWeather): string {
  const rain = w.rainPercent !== null && w.rainPercent >= SHOW_RAIN_FROM_PERCENT ? `, ${w.rainPercent}%` : "";
  const when = w.part === "evening" ? "Evening: " : "";
  return [temperature(w), `${when}${w.condition}${rain}`].filter(Boolean).join(" · ");
}
