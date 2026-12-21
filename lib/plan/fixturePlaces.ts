import type { PlaceRecord } from "@/lib/places/types";
import type { PlanPlace } from "./types";

/*
 * Sample places for tests (PLAN_FIXTURES=1). They never run on a Vercel
 * production deployment, so they can never reach users.
 */

function fixturePlace(n: number, id: string, name: string, lat: number, lng: number, category: string, pin = String(n), time: string | null = null): PlanPlace {
  return {
    id,
    number: n,
    pinLabel: pin,
    isMain: pin === String(n),
    plannedTime: time,
    openAtPlannedTime: time ? true : null,
    openUntil: time ? "01:00" : null,
    opensAt: null,
    name,
    address: "Zürich",
    lat,
    lng,
    rating: 4.5,
    ratingCount: 320,
    price: "$$$",
    category,
    hoursOnPlannedDay: "6:00 PM – 1:00 AM",
    googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
    websiteUri: "https://fixture.example/",
    photo: null,
    why: `Fixture place for tests: a good fit for the evening`,
    highlight: "a good fit",
  };
}

export function fixturePlaces() {
  return {
    dinner: fixturePlace(1, "fixture-dinner", "Fixture Sushi", 47.3726, 8.5389, "Japanese Restaurant", "1", "19:30"),
    dinnerAlt: fixturePlace(1, "fixture-dinner-alt", "Fixture Ramen", 47.3731, 8.5371, "Ramen Restaurant", "1a"),
    rooftop: fixturePlace(2, "fixture-rooftop", "Fixture Rooftop", 47.3752, 8.5411, "Cocktail Bar", "2", "22:00"),
    bar: fixturePlace(2, "fixture-bar", "Fixture Bar", 47.3745, 8.5402, "Cocktail Bar", "2", "22:00"),
  };
}

const FIXTURE_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The same sample places as Google records, open 18:00 to 01:00 every day. */
export function toFixtureRecord(place: PlanPlace): PlaceRecord {
  return {
    id: place.id,
    name: place.name,
    address: place.address,
    location: { lat: place.lat, lng: place.lng },
    rating: place.rating,
    ratingCount: place.ratingCount,
    priceLevel: "PRICE_LEVEL_EXPENSIVE",
    primaryType: "restaurant",
    category: place.category,
    googleMapsUri: place.googleMapsUri,
    websiteUri: place.websiteUri,
    photo: null,
    weekdayHours: FIXTURE_DAYS.map((day) => `${day}: ${place.hoursOnPlannedDay}`),
    periods: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ open: { day, hour: 18, minute: 0 }, close: { day: (day + 1) % 7, hour: 1, minute: 0 } })),
    businessStatus: "OPERATIONAL",
  };
}

export function assertNotProduction(): void {
  if (process.env.VERCEL_ENV === "production") throw new Error("Fixture mode is disabled in production");
}

/** Place Details stand-in for shared plans in fixture mode. */
export async function getFixturePlace(placeId: string): Promise<PlaceRecord | null> {
  assertNotProduction();
  const found = Object.values(fixturePlaces()).find((p) => p.id === placeId);
  return found ? toFixtureRecord(found) : null;
}
