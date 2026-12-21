import type { RouteLeg } from "@/lib/routes/types";

/** Types shared by the server stream and the client UI. No server imports here. */

export const WHO = ["friends", "parents", "family", "kids", "partner", "solo"] as const;
export const BUDGET = ["0", "30", "80", "999"] as const;
export const WEEKDAY = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
/** A weekday means the next such day, today included. */
export const WHEN = ["now", "tonight", "tomorrow", "weekend", ...WEEKDAY] as const;
export const DISTANCE = ["10", "30", "60"] as const;
export const ENERGY = ["1", "2", "3"] as const;

export type Who = (typeof WHO)[number];
export type Budget = (typeof BUDGET)[number];
export type Weekday = (typeof WEEKDAY)[number];
export type When = (typeof WHEN)[number];
export type Distance = (typeof DISTANCE)[number];
export type Energy = (typeof ENERGY)[number];

export interface PlanContext {
  who: Who | null;
  size: number | null;
  budget: Budget | null;
  /** Exact amount per person in CHF that the visitor typed; wins over the budget bucket. */
  budgetChf?: number | null;
  when: When | null;
  distance: Distance | null;
  energy: Energy | null;
}

export interface PlanRequestBody {
  request: string;
  location: string;
  context: PlanContext;
  /** The plan this run belongs to; its result is kept under this id. */
  planId?: string;
  /** True when the visitor typed the request themselves. */
  ownWords?: boolean;
  /** What the chat shows for this change. */
  asked?: string;
  previousSearchId?: string;
  pinnedPlaceIds?: string[];
  /** With a change: the first request, when the server does not have the plan. */
  base?: { request: string; ownWords: boolean };
}

export interface PhotoInfo {
  name: string;
  authors: { name: string; uri: string | null }[];
}

export interface PlanPlace {
  id: string;
  number: number;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating: number | null;
  ratingCount: number | null;
  price: string | null;
  /** Google's own price range for the place in CHF, when it has one. */
  priceRange?: { minChf: number | null; maxChf: number | null } | null;
  /** False when the place is priced in another currency: no CHF amount may be shown. */
  inChf?: boolean;
  category: string | null;
  hoursOnPlannedDay: string | null;
  googleMapsUri: string;
  websiteUri: string | null;
  photo: PhotoInfo | null;
  why: string;
  highlight: string | null;
  /** First place in a section is the main pick; the rest are alternatives. */
  isMain: boolean;
  /** What the map pin shows: "2" for a main pick, "2a" for its first alternative. */
  pinLabel: string;
  /** Time from the timeline, when this place is a stop on it. */
  plannedTime: string | null;
  /** Open at plannedTime on the planned day; null when unknown. */
  openAtPlannedTime: boolean | null;
  /** When open at plannedTime: 24h closing time ("22:30"); null if 24h or unknown. */
  openUntil: string | null;
  /** When closed at plannedTime: next opening time ("18:00"). */
  opensAt: string | null;
}

export interface FollowUp {
  question: string;
  options: string[];
}

export interface PlanSection {
  heading: string;
  subtitle: string;
  places: PlanPlace[];
}

export interface TimelineStop {
  time: string;
  label: string;
  placeId: string;
  placeName: string;
  number: number;
  minutesFromPrevious: number | null;
}

export type WeatherKind = "clear" | "partly" | "cloudy" | "rain" | "snow" | "storm" | "wind";

/** Google's forecast for the plan's day, for the part of the day the plan starts in. */
export interface PlanWeather {
  dayName: string;
  part: "day" | "evening";
  /** Google's wording, e.g. "Light rain". */
  condition: string;
  kind: WeatherKind;
  rainPercent: number | null;
  minC: number | null;
  maxC: number | null;
}

/** What the agent did for a version: its real steps and how many places it looked at. */
export interface AgentRecord {
  steps: { id: string; text: string }[];
  placesChecked: number;
}

export interface Plan {
  searchId: string;
  request: string;
  location: string;
  title: string;
  needs: string[];
  /** What the planner says in the chat. */
  reply: string;
  followUps: FollowUp[];
  /** Weekday the plan is for, e.g. "Saturday". Drives the opening hours shown. */
  dayName: string;
  timeline: TimelineStop[];
  sections: PlanSection[];
  /** How to get between consecutive timeline stops (walk or transit). */
  legs: RouteLeg[];
  /** Forecast for the plan's day; missing on older plans or when unavailable. */
  weather?: PlanWeather | null;
  /** The city's time zone; missing on older plans, which used Zurich's clock. */
  timeZone?: string;
  /** Missing on plans from before this was kept. */
  agent?: AgentRecord;
  /** The day it is for, yyyy-mm-dd on the city's calendar. */
  date?: string;
  /** Only title and day so far: an older version whose places are read when it is opened. */
  unopened?: boolean;
}

export type PlanErrorCode =
  | "bad_request"
  | "rate_limited"
  | "location_not_found"
  | "places_unavailable"
  | "ai_unavailable"
  | "no_plan"
  | "no_valid_places"
  | "off_topic"
  | "timeout"
  | "stopped"
  | "internal";

export type StepStatus = "active" | "done";

export type PlanEvent =
  | { type: "step"; id: string; text: string; status: StepStatus }
  | { type: "needs"; needs: string[] }
  /** saved: false when the plan could not be kept on the server. */
  | { type: "plan"; plan: Plan; saved?: boolean }
  | { type: "error"; code: PlanErrorCode; message: string }
  | { type: "done" };

export const ERROR_MESSAGES: Record<PlanErrorCode, string> = {
  bad_request: "That request could not be read. Try rephrasing it.",
  rate_limited: "You have made a lot of plans in the last hour. Give it a little while and try again.",
  location_not_found: "Could not find that city on the map. Check the spelling and try again.",
  places_unavailable: "Google Maps is not answering right now. Try again in a minute.",
  ai_unavailable: "The planner is busy right now. Try again in a minute.",
  no_plan: "There was no good plan for that. Try adding a bit more detail.",
  no_valid_places: "No real places fit that. Try a wider area or a different budget.",
  off_topic: "I can only help plan time out: food, drinks and things to see and do. Try something like \"Dinner with my parents on Saturday\".",
  timeout: "That took too long. Try again, or make the request a little simpler.",
  stopped: "Stopped. The plan stays as it was.",
  internal: "Something went wrong here. Try again.",
};
