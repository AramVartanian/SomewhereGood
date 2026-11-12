import type { Budget, Distance, Energy, When, Who } from "./types";

/** Icon names map to Lucide components in components/Icon.tsx. */
export type IconName =
  | "users" | "heart-handshake" | "house" | "baby" | "heart" | "user"
  | "leaf" | "coins" | "wallet" | "sparkles"
  | "timer" | "sun-medium" | "sun" | "luggage" | "calendar" | "moon"
  | "footprints" | "tram-front" | "train-front"
  | "utensils" | "wine" | "palette" | "trees" | "mountain-snow" | "bath" | "activity" | "tree-pine"
  | "sofa" | "smile" | "zap";

export interface Option<V extends string> {
  value: V;
  label: string;
  icon: IconName;
  hint?: string;
}

export const WHO_OPTIONS: Option<Who>[] = [
  { value: "friends", label: "Friends", icon: "users" },
  { value: "parents", label: "Parents", icon: "heart-handshake" },
  { value: "family", label: "Family", icon: "house" },
  { value: "kids", label: "Family with kids", icon: "baby" },
  { value: "partner", label: "A date / partner", icon: "heart" },
  { value: "solo", label: "Just me", icon: "user" },
];

export const BUDGET_OPTIONS: Option<Budget>[] = [
  { value: "0", label: "Free", icon: "leaf", hint: "Walks, views, markets" },
  { value: "30", label: "Under CHF 30", icon: "coins", hint: "Low-key" },
  { value: "80", label: "Under CHF 80", icon: "wallet", hint: "Comfortable" },
  { value: "999", label: "No limit", icon: "sparkles", hint: "Treat them" },
];

export const WHEN_OPTIONS: Option<When>[] = [
  { value: "now", label: "Today", icon: "sun" },
  { value: "tonight", label: "Tonight", icon: "moon" },
  { value: "tomorrow", label: "Tomorrow", icon: "sun-medium" },
  { value: "weekend", label: "This weekend", icon: "calendar" },
];

export const DISTANCE_OPTIONS: Option<Distance>[] = [
  { value: "10", label: "Stay in the centre", icon: "footprints", hint: "~10 min" },
  { value: "30", label: "City and around", icon: "tram-front", hint: "up to 30 min" },
  { value: "60", label: "Day-trip distance", icon: "train-front", hint: "up to 1 hour" },
];

export const ENERGY_OPTIONS: Option<Energy>[] = [
  { value: "1", label: "Chill", icon: "sofa" },
  { value: "2", label: "Balanced", icon: "smile" },
  { value: "3", label: "Up for anything", icon: "zap" },
];

export type Duration = "2" | "4" | "8" | "16";

export const DURATION_OPTIONS: Option<Duration>[] = [
  { value: "2", label: "A couple of hours", icon: "timer" },
  { value: "4", label: "Half a day", icon: "sun-medium" },
  { value: "8", label: "A full day", icon: "sun" },
  { value: "16", label: "The whole weekend", icon: "luggage" },
];

export type Vibe = "food" | "drinks" | "culture" | "outdoors" | "views" | "relax" | "active" | "festive" | "nightlife";

export const VIBE_OPTIONS: Option<Vibe>[] = [
  { value: "food", label: "Good food", icon: "utensils" },
  { value: "drinks", label: "Drinks", icon: "wine" },
  { value: "culture", label: "Culture & museums", icon: "palette" },
  { value: "outdoors", label: "Outdoors", icon: "trees" },
  { value: "views", label: "Views", icon: "mountain-snow" },
  { value: "relax", label: "Relaxing", icon: "bath" },
  { value: "active", label: "Active", icon: "activity" },
  { value: "festive", label: "Seasonal & festive", icon: "tree-pine" },
  { value: "nightlife", label: "Nightlife", icon: "moon" },
];

export const EXAMPLE_PROMPTS = [
  "Drinks with friends under CHF 50",
  "Parents visiting, full day, not too much walking",
  "Coffee date on Sunday morning",
  "Barcelona for 3 days, plan my itinerary",
  "Family day with kids, max 30 min away",
];

export function labelOf<V extends string>(options: Option<V>[], value: V | null): string | null {
  return options.find((o) => o.value === value)?.label ?? null;
}
