/**
 * Cities the planner works in. The location is picked from this list, never
 * typed, so only these fixed values reach Google and the planner.
 */
export const CITY_IDS = [
  "zurich",
  "basel",
  "bern",
  "geneva",
  "lausanne",
  "lucerne",
  "lugano",
  "st-gallen",
  "winterthur",
  "zug",
  "amsterdam",
  "barcelona",
  "berlin",
  "lisbon",
  "london",
  "milan",
  "munich",
  "paris",
  "rome",
  "vienna",
] as const;

export type CityId = (typeof CITY_IDS)[number];

export interface City {
  id: CityId;
  /** Shown in the picker and on the plan. */
  name: string;
  /** Sent to Google to find the city centre. */
  query: string;
  group: "Switzerland" | "City trips";
}

export const DEFAULT_CITY: CityId = "zurich";

export const CITIES: readonly City[] = [
  { id: "zurich", name: "Zurich", query: "Zurich, Switzerland", group: "Switzerland" },
  { id: "basel", name: "Basel", query: "Basel, Switzerland", group: "Switzerland" },
  { id: "bern", name: "Bern", query: "Bern, Switzerland", group: "Switzerland" },
  { id: "geneva", name: "Geneva", query: "Geneva, Switzerland", group: "Switzerland" },
  { id: "lausanne", name: "Lausanne", query: "Lausanne, Switzerland", group: "Switzerland" },
  { id: "lucerne", name: "Lucerne", query: "Lucerne, Switzerland", group: "Switzerland" },
  { id: "lugano", name: "Lugano", query: "Lugano, Switzerland", group: "Switzerland" },
  { id: "st-gallen", name: "St. Gallen", query: "St. Gallen, Switzerland", group: "Switzerland" },
  { id: "winterthur", name: "Winterthur", query: "Winterthur, Switzerland", group: "Switzerland" },
  { id: "zug", name: "Zug", query: "Zug, Switzerland", group: "Switzerland" },
  { id: "amsterdam", name: "Amsterdam", query: "Amsterdam, Netherlands", group: "City trips" },
  { id: "barcelona", name: "Barcelona", query: "Barcelona, Spain", group: "City trips" },
  { id: "berlin", name: "Berlin", query: "Berlin, Germany", group: "City trips" },
  { id: "lisbon", name: "Lisbon", query: "Lisbon, Portugal", group: "City trips" },
  { id: "london", name: "London", query: "London, United Kingdom", group: "City trips" },
  { id: "milan", name: "Milan", query: "Milan, Italy", group: "City trips" },
  { id: "munich", name: "Munich", query: "Munich, Germany", group: "City trips" },
  { id: "paris", name: "Paris", query: "Paris, France", group: "City trips" },
  { id: "rome", name: "Rome", query: "Rome, Italy", group: "City trips" },
  { id: "vienna", name: "Vienna", query: "Vienna, Austria", group: "City trips" },
];

const BY_ID = new Map<string, City>(CITIES.map((c) => [c.id, c]));
const BY_NAME = new Map<string, City>(CITIES.map((c) => [c.name.toLowerCase(), c]));

/**
 * Maps any incoming value to a known city id. Accepts ids and, for links and
 * saved plans from before the picker, plain city names like "Zurich".
 * Anything else falls back to Zurich.
 */
export function toCityId(value: string | null | undefined): CityId {
  const key = (value ?? "").trim().toLowerCase();
  return (BY_ID.get(key) ?? BY_NAME.get(key) ?? BY_NAME.get(key.split(",")[0]?.trim() ?? ""))?.id ?? DEFAULT_CITY;
}

export function cityById(id: CityId): City {
  return BY_ID.get(id) as City;
}
