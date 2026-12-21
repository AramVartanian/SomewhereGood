import type { PriceRangeChf } from "./priceRange";

export const PRICE_LEVELS = [
  "PRICE_LEVEL_FREE",
  "PRICE_LEVEL_INEXPENSIVE",
  "PRICE_LEVEL_MODERATE",
  "PRICE_LEVEL_EXPENSIVE",
  "PRICE_LEVEL_VERY_EXPENSIVE",
] as const;

export type PriceLevel = (typeof PRICE_LEVELS)[number];

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PhotoRef {
  name: string;
  authors: { name: string; uri: string | null }[];
}

/** Google's opening period. day: 0 = Sunday. A missing close means open around the clock. */
export interface OpeningPeriod {
  open: { day: number; hour: number; minute: number };
  close: { day: number; hour: number; minute: number } | null;
}

/** Full record we keep server side. Everything here came from Google Places. */
export interface PlaceRecord {
  id: string;
  name: string;
  address: string;
  location: LatLng;
  rating: number | null;
  ratingCount: number | null;
  priceLevel: PriceLevel | null;
  /** Google's price range in CHF. Optional: records cached before this field existed do not have it. */
  priceRange?: PriceRangeChf | null;
  primaryType: string | null;
  category: string | null;
  googleMapsUri: string;
  websiteUri: string | null;
  photo: PhotoRef | null;
  /** Seven entries, Monday first, as Google formats them ("Monday: 9:00 AM – 5:00 PM"). */
  weekdayHours: string[] | null;
  /** Optional: records cached before this field existed do not have it. */
  periods?: OpeningPeriod[] | null;
  businessStatus: string | null;
}

/** Compact shape the model sees. Keeps tokens low. */
export interface PlaceSummary {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  rating: number | null;
  ratingCount: number | null;
  price: string | null;
  category: string | null;
  hoursOnPlannedDay: string | null;
  distanceFromCenterM: number;
}

export interface ResolvedLocation {
  label: string;
  center: LatLng;
  radiusM: number;
  /** The city's time zone ("America/New_York"); missing means the default clock. */
  timeZone?: string;
  /** False where prices are in another currency than CHF. */
  inChf?: boolean;
}

export class PlacesError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "PlacesError";
  }
}
