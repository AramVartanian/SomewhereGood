/** Types shared by the server stream and the client UI. No server imports here. */

export const WHO = ["friends", "parents", "family", "kids", "partner", "solo"] as const;
export const BUDGET = ["0", "30", "80", "999"] as const;
export const WHEN = ["now", "tonight", "tomorrow", "weekend"] as const;
export const DISTANCE = ["10", "30", "60"] as const;
export const ENERGY = ["1", "2", "3"] as const;

export type Who = (typeof WHO)[number];
export type Budget = (typeof BUDGET)[number];
export type When = (typeof WHEN)[number];
export type Distance = (typeof DISTANCE)[number];
export type Energy = (typeof ENERGY)[number];

export interface PlanContext {
  who: Who | null;
  size: number | null;
  budget: Budget | null;
  when: When | null;
  distance: Distance | null;
  energy: Energy | null;
}

export interface PlanRequestBody {
  request: string;
  location: string;
  context: PlanContext;
  previousSearchId?: string;
  pinnedPlaceIds?: string[];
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
  category: string | null;
  hoursOnPlannedDay: string | null;
  googleMapsUri: string;
  websiteUri: string | null;
  photo: PhotoInfo | null;
  why: string;
  highlight: string | null;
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
  walkMinutesFromPrevious: number | null;
}

export interface Plan {
  searchId: string;
  request: string;
  location: string;
  title: string;
  needs: string[];
  timeline: TimelineStop[];
  sections: PlanSection[];
}

export type PlanErrorCode =
  | "bad_request"
  | "rate_limited"
  | "location_not_found"
  | "places_unavailable"
  | "ai_unavailable"
  | "no_plan"
  | "no_valid_places"
  | "timeout"
  | "internal";

export type StepStatus = "active" | "done";

export type PlanEvent =
  | { type: "step"; id: string; text: string; status: StepStatus }
  | { type: "needs"; needs: string[] }
  | { type: "plan"; plan: Plan }
  | { type: "error"; code: PlanErrorCode; message: string }
  | { type: "done" };

export const ERROR_MESSAGES: Record<PlanErrorCode, string> = {
  bad_request: "We could not read that request. Try rephrasing it.",
  rate_limited: "You have made a lot of plans in the last hour. Give it a little while and try again.",
  location_not_found: "We could not find that place on the map. Check the location and try again.",
  places_unavailable: "Google Maps is not answering right now. Try again in a minute.",
  ai_unavailable: "Our planner is busy right now. Try again in a minute.",
  no_plan: "We could not put a plan together for that. Try adding a bit more detail.",
  no_valid_places: "We could not find real places that fit. Try a wider area or a different budget.",
  timeout: "That took too long. Try again, or make the request a little simpler.",
  internal: "Something went wrong on our side. Try again.",
};
