/**
 * What a shared plan keeps: our own text, place ids and pin numbers. Nothing
 * Google returned (names, addresses, ratings, hours, photos, prices,
 * coordinates) and nothing the visitor typed. Place content is read fresh
 * from Google when the link is opened.
 */
export interface SharePlace {
  id: string;
  number: number;
  pinLabel: string;
  isMain: boolean;
  why: string;
  highlight: string | null;
  plannedTime: string | null;
}

export interface ShareSection {
  heading: string;
  subtitle: string;
  places: SharePlace[];
}

export interface ShareStop {
  time: string;
  label: string;
  placeId: string;
  number: number;
}

export interface ShareSkeleton {
  version: 1;
  title: string;
  /** Weekday the plan is for, e.g. "Saturday". */
  dayName: string;
  /** City label, e.g. "Zurich". */
  location: string;
  /** The city's time zone, when it is not the default. */
  timeZone?: string;
  /** False where prices are not in CHF. */
  inChf?: boolean;
  sections: ShareSection[];
  timeline: ShareStop[];
}

export type ShareResponse = { ok: true; id: string; path: string } | { ok: false; reason: "expired" | "rate_limited" | "bad_request" | "unavailable" };
