import type { WeatherKind } from "./types";

/** The chat suggestion offered when the plan's day looks wet. */
export const RAIN_SWITCH = {
  label: "Make it rain-proof",
  request: "Rain is forecast. Swap outdoor stops for indoor ones nearby and keep the rest.",
} as const;

const WET: ReadonlySet<WeatherKind> = new Set(["rain", "snow", "storm"]);

interface ChatLine {
  role: "user" | "assistant";
  text: string;
}

/**
 * Offer the rain switch when the forecast for the plan is rain, snow or a
 * storm, no refinement is running, and it was not used in this chat yet.
 */
export function offerRainSwitch(kind: WeatherKind | null | undefined, busy: boolean, messages: readonly ChatLine[]): boolean {
  if (!kind || !WET.has(kind) || busy) return false;
  return !messages.some((m) => m.role === "user" && m.text.includes(RAIN_SWITCH.label));
}
