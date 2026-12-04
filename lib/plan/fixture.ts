import { encodePolyline } from "@/lib/routes/polyline";
import { encodeEvent } from "@/lib/sse";
import { cityById } from "./cities";
import type { ValidPlanRequest } from "./request";
import { ERROR_MESSAGES, type Plan, type PlanEvent, type PlanPlace } from "./types";

/*
 * Test-only replay used by Playwright (PLAN_FIXTURES=1). It never runs on a
 * Vercel production deployment, so these sample places can never reach users.
 */

const STEP_DELAY_MS = 120;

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

function fixturePlan(req: ValidPlanRequest, searchId: string): Plan {
  const refined = Boolean(req.previousSearchId);
  // Google's own CHF range on the dinner; the rest only have a price level, so both price paths show.
  const dinner = { ...fixturePlace(1, "fixture-dinner", "Fixture Sushi", 47.3726, 8.5389, "Japanese Restaurant", "1", "19:30"), priceRange: { minChf: 40, maxChf: 70 } };
  const dinnerAlt = fixturePlace(1, "fixture-dinner-alt", "Fixture Ramen", 47.3731, 8.5371, "Ramen Restaurant", "1a");
  const bar = refined
    ? fixturePlace(2, "fixture-rooftop", "Fixture Rooftop", 47.3752, 8.5411, "Cocktail Bar", "2", "22:00")
    : fixturePlace(2, "fixture-bar", "Fixture Bar", 47.3745, 8.5402, "Cocktail Bar", "2", "22:00");
  return {
    searchId,
    request: req.request,
    location: cityById(req.location).query,
    title: refined ? "A cheaper take on your night" : "A classy sushi dinner and drinks",
    needs: ["Sushi", "Cocktails", "3 people"],
    reply: refined
      ? "Swapped the bar for a rooftop two minutes away, the rest stays as it was."
      : "Sushi at 19:30, then a four minute walk to proper cocktails.",
    followUps: refined ? [] : [{ question: "What music do you want later?", options: ["House/Techno", "Hip-hop", "Charts"] }],
    dayName: "Saturday",
    weather: { dayName: "Saturday", part: "evening", condition: "Light rain", kind: "rain", rainPercent: 60, minC: 4, maxC: 9 },
    legs: [
      {
        fromPlaceId: dinner.id,
        toPlaceId: bar.id,
        mode: "walk",
        minutes: 4,
        estimated: false,
        segments: [
          { mode: "walk", minutes: 4, paths: [encodePolyline([{ lat: dinner.lat, lng: dinner.lng }, { lat: 47.3736, lng: 8.5396 }, { lat: bar.lat, lng: bar.lng }])], line: null, color: null, fromStop: null, toStop: null, stops: null },
        ],
      },
    ],
    timeline: [
      { time: "19:30", label: "Dinner", placeId: dinner.id, placeName: dinner.name, number: 1, minutesFromPrevious: null },
      { time: "22:00", label: "Drinks", placeId: bar.id, placeName: bar.name, number: 2, minutesFromPrevious: 4 },
    ],
    sections: [
      { heading: "Japanese dinner", subtitle: "Dressy start", places: [dinner, dinnerAlt] },
      { heading: "Cocktails", subtitle: "Proper drinks", places: [bar] },
    ],
  };
}

function fixtureEvents(req: ValidPlanRequest): PlanEvent[] {
  if (req.request.includes("fixture:error")) {
    return [
      { type: "step", id: "understand", text: "Reading the vibe", status: "active" },
      { type: "error", code: "places_unavailable", message: ERROR_MESSAGES.places_unavailable },
      { type: "done" },
    ];
  }
  const searchId = req.previousSearchId ? "33333333-3333-4333-8333-333333333333" : "44444444-4444-4444-8444-444444444444";
  return [
    { type: "step", id: "understand", text: "Reading the vibe", status: "active" },
    { type: "needs", needs: ["Sushi", "Cocktails", "3 people"] },
    { type: "step", id: "understand", text: "Cooking up the chicest girls' night in town", status: "done" },
    { type: "step", id: "search-1", text: "Sniping the nicest sushi counter in town", status: "active" },
    { type: "step", id: "search-1", text: "Sniping the nicest sushi counter in town", status: "done" },
    { type: "step", id: "compare", text: "Weighing up 2 spots on rating, price and distance", status: "done" },
    { type: "step", id: "build", text: "Putting the finishing touches on your plan", status: "active" },
    { type: "step", id: "build", text: "Putting the finishing touches on your plan", status: "done" },
    { type: "plan", plan: fixturePlan(req, searchId) },
    { type: "done" },
  ];
}

export function replayFixture(req: ValidPlanRequest): ReadableStream<Uint8Array> {
  if (process.env.VERCEL_ENV === "production") throw new Error("Fixture mode is disabled in production");
  const encoder = new TextEncoder();
  const events = fixtureEvents(req);
  return new ReadableStream({
    async start(controller) {
      for (const event of events) {
        controller.enqueue(encoder.encode(encodeEvent(event)));
        await new Promise((r) => setTimeout(r, STEP_DELAY_MS));
      }
      controller.close();
    },
  });
}
