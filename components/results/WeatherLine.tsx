import { Cloud, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun, Wind, type LucideIcon } from "lucide-react";
import type { PlanWeather, WeatherKind } from "@/lib/plan/types";
import { weatherText } from "@/lib/weather/display";

const ICONS: Record<WeatherKind, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
  wind: Wind,
};

/** Google's forecast for the plan's day, next to the day and city. */
export function WeatherLine({ weather }: { weather: PlanWeather }) {
  const Icon = ICONS[weather.kind];
  const text = weatherText(weather);
  return (
    <span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-ink" title={`Forecast for ${weather.dayName} from Google`} data-testid="plan-weather">
      <Icon size={15} strokeWidth={1.5} className="text-red" aria-hidden="true" />
      <span className="sr-only">Weather on {weather.dayName}: </span>
      {text}
    </span>
  );
}
