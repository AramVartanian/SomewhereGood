/**
 * Cities offered as suggestions. Any other city can be typed: the text is held to
 * a strict shape here (letters only, short), goes to Google as a place query, and
 * only a result Google itself calls a city or region is planned for. The planner
 * is given Google's name for the place, never the typed text.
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
  "new-york",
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

export const DEFAULT_CITY: CityId = "new-york";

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
  { id: "new-york", name: "New York", query: "New York, NY, USA", group: "City trips" },
  { id: "paris", name: "Paris", query: "Paris, France", group: "City trips" },
  { id: "rome", name: "Rome", query: "Rome, Italy", group: "City trips" },
  { id: "vienna", name: "Vienna", query: "Vienna, Austria", group: "City trips" },
];

const BY_ID = new Map<string, City>(CITIES.map((c) => [c.id, c]));
const BY_NAME = new Map<string, City>(CITIES.map((c) => [c.name.toLowerCase(), c]));
const BY_QUERY = new Map<string, City>(CITIES.map((c) => [c.query.toLowerCase(), c]));

/** Longest city text accepted, and the most words each part may have ("San Cristobal de las Casas, Chiapas, Mexico"). */
export const MAX_CITY_LENGTH = 60;
const MAX_CITY_WORDS = 5;
export const MIN_CITY_LENGTH = 2;
/** A name made of letters, with spaces, dots, apostrophes and hyphens inside ("'s-Hertogenbosch"), and at most two parts after it ("Washington, DC, USA"). */
const CITY_SHAPE = /^'?\p{L}[\p{L}\p{M}' .-]*(?:, ?\p{L}[\p{L}\p{M}' .-]*){0,2}$/u;
const NOT_CITY_CHARS = /[^\p{L}\p{M}' .,-]/gu;

/** Drops every character a city name cannot have, for the field as the visitor types. */
export function stripCityText(value: string): string {
  return value.replace(/’/g, "'").replace(NOT_CITY_CHARS, "").replace(/\s+/g, " ").slice(0, MAX_CITY_LENGTH);
}

/** The typed city in a safe shape, or null when it does not look like a place name. */
export function cleanCityText(value: string | null | undefined): string | null {
  const text = (value ?? "").normalize("NFC").replace(/\s+/g, " ").trim().replace(/’/g, "'");
  if (text.length < MIN_CITY_LENGTH || text.length > MAX_CITY_LENGTH) return null;
  if (text.split(",").some((part) => part.trim().split(" ").length > MAX_CITY_WORDS)) return null;
  return CITY_SHAPE.test(text) ? text : null;
}

function knownCity(value: string | null | undefined): City | undefined {
  const key = (value ?? "").trim().toLowerCase().replace(/\s*,\s*/g, ", ");
  // With a country only the same country counts: "Paris, Texas" is not Paris.
  return BY_ID.get(key) ?? BY_NAME.get(key) ?? BY_QUERY.get(key);
}

/**
 * Maps any incoming value to a known city id. Accepts ids and, for links and
 * saved plans from before the picker, plain city names like "Zurich".
 * Anything else falls back to the default city.
 */
export function toCityId(value: string | null | undefined): CityId {
  return knownCity(value)?.id ?? DEFAULT_CITY;
}

/**
 * The location a plan is made for: the id of a suggested city, or a typed city
 * name in a safe shape. The default city when nothing was given, null when the text does
 * not look like a city.
 */
export function parseLocation(value: string | null | undefined): string | null {
  if (!value?.trim()) return DEFAULT_CITY;
  return knownCity(value)?.id ?? cleanCityText(value);
}

/**
 * The same for the browser, which keeps what the visitor typed (letters only)
 * even when it is not a city, so the server can say it was not found.
 */
export function toLocation(value: string | null | undefined): string {
  return parseLocation(value) ?? (stripCityText(value ?? "").trim() || DEFAULT_CITY);
}

export function isKnownCity(location: string): location is CityId {
  return BY_ID.has(location);
}

/** What the visitor sees for a location. */
export function locationName(location: string): string {
  return BY_ID.get(location)?.name ?? location;
}

/** What Google is asked to find for a location. */
export function locationQuery(location: string): string {
  return BY_ID.get(location)?.query ?? location;
}

export function cityById(id: CityId): City {
  return BY_ID.get(id) as City;
}

/** Other names people search an offered city by. */
const OTHER_NAMES: Partial<Record<CityId, readonly string[]>> = {
  zurich: ["Zurigo"],
  basel: ["Bale", "Basle"],
  bern: ["Berne", "Berna"],
  geneva: ["Genf", "Geneve", "Ginevra"],
  lucerne: ["Luzern", "Lucerna"],
  "st-gallen": ["Sankt Gallen", "Saint Gall"],
  winterthur: ["Winti"],
  lisbon: ["Lissabon", "Lisboa"],
  london: ["Londres"],
  milan: ["Mailand", "Milano"],
  munich: ["Munchen", "Muenchen"],
  rome: ["Rom", "Roma"],
  vienna: ["Wien"],
};

/** One choice in the city chooser. */
export interface CityOption {
  /** What the plan is asked for: a suggested city's id or a city name in the accepted shape. */
  location: string;
  name: string;
  /** Region and country, to tell two cities with the same name apart. */
  detail: string;
}

/** Found by search but not offered: Google files Monaco as a country and leaves it out of its city suggestions. */
const MONACO: CityOption = { location: "Monte Carlo, Monaco", name: "Monaco", detail: "Monte Carlo" };

const MAX_CITY_OPTIONS = 7;
const MIN_COUNTRY_LETTERS = 3;

/** Lower case without accents or dots, so "Zürich" and "St. Gallen" are found either way. */
function searchKey(value: string): string {
  return value.normalize("NFD").replace(/[\p{M}.]/gu, "").toLowerCase().trim();
}

export function knownCityOption(city: City): CityOption {
  return { location: city.id, name: city.name, detail: city.query.split(", ")[1] };
}

/** Suggested cities whose name, in any of its languages, or whose country starts with the text. */
export function searchKnownCities(query: string): CityOption[] {
  const key = searchKey(query);
  if (!key) return [];
  const offered = CITIES.filter((city) => {
    const isNamed = [city.name, ...(OTHER_NAMES[city.id] ?? [])].some((name) => searchKey(name).startsWith(key));
    return isNamed || (key.length >= MIN_COUNTRY_LETTERS && searchKey(city.query.split(", ")[1]).startsWith(key));
  }).map(knownCityOption);
  return key.length >= MIN_COUNTRY_LETTERS && "monaco".startsWith(key) ? [...offered, MONACO] : offered;
}

/** Offered cities first, then Google's, each place once. */
export function mergeCityOptions(known: readonly CityOption[], suggested: readonly CityOption[]): CityOption[] {
  const byLocation = new Map([...suggested, ...known].map((option) => [option.location, option]));
  const order = new Set([...known, ...suggested].map((option) => option.location));
  return [...order].slice(0, MAX_CITY_OPTIONS).map((location) => byLocation.get(location) as CityOption);
}
