import { validatePlan } from "@/lib/agent/validate";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan } from "@/lib/plan/types";
import { place } from "./fixtures";

export const REQUEST_TEXT = "Dinner for my mum's 70th, she hates loud places";

export const RECORDS: PlaceRecord[] = [
  place("ChIJdinner", 47.3726, 8.5389, {
    name: "Kronenhalle",
    address: "Rämistrasse 4, Zürich",
    periods: [5, 6].map((day) => ({ open: { day, hour: 18, minute: 0 }, close: { day, hour: 23, minute: 30 } })),
  }),
  place("ChIJdinnerAlt", 47.3731, 8.5371, { name: "Zunfthaus zur Waag", address: "Münsterhof 8, Zürich" }),
  place("ChIJbar", 47.3745, 8.5402, { name: "Widder Bar", address: "Widdergasse 6, Zürich" }),
];

/** A real plan through the same validation the planner uses. */
export function samplePlan(): Plan {
  const { plan } = validatePlan(
    {
      reply: "Here is a calm evening for your mum.",
      followUps: [{ question: "Any dietary needs?", options: ["Vegetarian"] }],
      plannedDay: "Saturday",
      title: "A quiet birthday dinner",
      needs: ["Quiet", "Birthday"],
      timeline: [
        { time: "19:00", placeId: "ChIJdinner", label: "Dinner" },
        { time: "21:30", placeId: "ChIJbar", label: "A nightcap" },
      ],
      sections: [
        {
          heading: "Dinner",
          subtitle: "Calm and classic",
          places: [
            { placeId: "ChIJdinner", why: "Classic room with soft light", highlight: "soft light" },
            { placeId: "ChIJdinnerAlt", why: "Old guild hall, quiet tables", highlight: null },
          ],
        },
        { heading: "Nightcap", subtitle: "A short walk", places: [{ placeId: "ChIJbar", why: "Hushed bar with good whisky", highlight: null }] },
      ],
    },
    {
      allowed: new Map(RECORDS.map((r) => [r.id, r])),
      pinnedPlaceIds: [],
      plannedJsDay: 6,
      searchId: "3f0e8a52-6f0b-4a53-9a4b-0c1f6f1d2e3a",
      request: REQUEST_TEXT,
      location: "Zürich, Switzerland",
    },
  );
  return plan;
}
