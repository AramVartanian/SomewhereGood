import type { PlaceRecord } from "@/lib/places/types";

export const WEEK = [
  "Monday: Closed",
  "Tuesday: 6:00 PM – 11:00 PM",
  "Wednesday: 6:00 PM – 11:00 PM",
  "Thursday: 6:00 PM – 11:00 PM",
  "Friday: 6:00 PM – 1:00 AM",
  "Saturday: 6:00 PM – 1:00 AM",
  "Sunday: Closed",
];

export function rawPlace(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "ChIJsushi1",
    displayName: { text: "Sushi Ko" },
    shortFormattedAddress: "Rennweg 10, Zürich",
    location: { latitude: 47.3726, longitude: 8.5389 },
    googleMapsUri: "https://maps.google.com/?cid=1",
    primaryType: "japanese_restaurant",
    primaryTypeDisplayName: { text: "Japanese Restaurant" },
    photos: [{ name: "places/ChIJsushi1/photos/abc", authorAttributions: [{ displayName: "Ann", uri: "https://maps.google.com/u/1" }] }],
    businessStatus: "OPERATIONAL",
    rating: 4.6,
    userRatingCount: 812,
    priceLevel: "PRICE_LEVEL_EXPENSIVE",
    regularOpeningHours: { weekdayDescriptions: WEEK },
    websiteUri: "https://sushiko.example",
    ...overrides,
  };
}

export function place(id: string, lat: number, lng: number, extra: Partial<PlaceRecord> = {}): PlaceRecord {
  return {
    id,
    name: `Place ${id}`,
    address: "Zürich",
    location: { lat, lng },
    rating: 4.5,
    ratingCount: 100,
    priceLevel: "PRICE_LEVEL_MODERATE",
    primaryType: "bar",
    category: "Bar",
    googleMapsUri: `https://maps.google.com/?q=${id}`,
    websiteUri: null,
    photo: null,
    weekdayHours: WEEK,
    businessStatus: "OPERATIONAL",
    ...extra,
  };
}
