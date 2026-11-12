import { describe, expect, it } from "vitest";
import { NoValidPlacesError, stripEmDashes, validatePlan, type RawPlanInput } from "@/lib/agent/validate";
import type { PlaceRecord } from "@/lib/places/types";
import { place } from "./fixtures";

const sushi = place("sushi", 47.3726, 8.5389, { name: "Sushi Ko" });
const bar = place("bar", 47.3745, 8.5402, { name: "Kronenhalle Bar" });
const club = place("club", 47.3797, 8.5247, { name: "Hive" });
const allowed: ReadonlyMap<string, PlaceRecord> = new Map([sushi, bar, club].map((p) => [p.id, p]));

function ctx(overrides: Partial<Parameters<typeof validatePlan>[1]> = {}) {
  return { allowed, pinnedPlaceIds: [], plannedJsDay: 5, searchId: "s1", request: "sushi then bar then club", location: "Zurich", ...overrides };
}

function input(overrides: Partial<RawPlanInput> = {}): RawPlanInput {
  return {
    title: "A classy sushi dinner and night out",
    needs: ["Sushi", "Cocktails", "Clubbing"],
    timeline: [
      { time: "19:30", placeId: "sushi", label: "Dinner" },
      { time: "22:00", placeId: "bar", label: "Cocktails" },
      { time: "23:30", placeId: "club", label: "Dancing" },
    ],
    sections: [
      { heading: "Japanese dinner", subtitle: "Dressy start", places: [{ placeId: "sushi", why: "Polished room, great omakase for three", highlight: "great omakase" }] },
      { heading: "Cocktails", subtitle: "Proper drinks", places: [{ placeId: "bar", why: "Classic bar with art on the walls", highlight: "art on the walls" }] },
      { heading: "Clubs", subtitle: "Late", places: [{ placeId: "club", why: "Techno until morning", highlight: "until morning" }] },
    ],
    ...overrides,
  };
}

describe("validatePlan", () => {
  it("hydrates every place from Google data, never from the model's text", () => {
    const { plan, droppedIds } = validatePlan(input(), ctx());
    expect(droppedIds).toEqual([]);
    expect(plan.sections.map((s) => s.heading)).toEqual(["Japanese dinner", "Cocktails", "Clubs"]);
    const first = plan.sections[0].places[0];
    expect(first).toMatchObject({ id: "sushi", name: "Sushi Ko", rating: 4.5, price: "$$", hoursOnPlannedDay: "6:00 PM – 1:00 AM", number: 1 });
  });

  it("drops a place id that was not returned by Google Places", () => {
    const raw = input({
      sections: [
        { heading: "Dinner", subtitle: "x", places: [{ placeId: "invented-123", why: "Made up", highlight: null }, { placeId: "sushi", why: "Real", highlight: null }] },
      ],
      timeline: [{ time: "19:00", placeId: "invented-123", label: "Dinner" }],
    });
    const { plan, droppedIds } = validatePlan(raw, ctx());
    expect(droppedIds).toEqual(["invented-123"]);
    expect(plan.sections[0].places.map((p) => p.id)).toEqual(["sushi"]);
    expect(plan.timeline).toEqual([]);
  });

  it("rejects a plan when the model answered without any real places", () => {
    const raw = input({
      timeline: [],
      sections: [{ heading: "Dinner", subtitle: "x", places: [{ placeId: "Sushi Ko Zurich", why: "From memory", highlight: null }] }],
    });
    expect(() => validatePlan(raw, ctx({ allowed: new Map() }))).toThrow(NoValidPlacesError);
  });

  it("drops sections left empty and duplicate places", () => {
    const raw = input({
      timeline: [],
      sections: [
        { heading: "A", subtitle: "", places: [{ placeId: "sushi", why: "one", highlight: null }] },
        { heading: "B", subtitle: "", places: [{ placeId: "sushi", why: "again", highlight: null }] },
        { heading: "C", subtitle: "", places: [{ placeId: "nope", why: "fake", highlight: null }] },
      ],
    });
    const { plan } = validatePlan(raw, ctx());
    expect(plan.sections.map((s) => s.heading)).toEqual(["A"]);
  });

  it("adds walking minutes between timeline stops and numbers pins in timeline order", () => {
    const { plan } = validatePlan(input(), ctx());
    expect(plan.timeline.map((t) => t.number)).toEqual([1, 2, 3]);
    expect(plan.timeline[0].walkMinutesFromPrevious).toBeNull();
    expect(plan.timeline[1].walkMinutesFromPrevious).toBeGreaterThan(0);
    expect(plan.timeline[1].placeName).toBe("Kronenhalle Bar");
  });

  it("clears a highlight that is not part of the why text", () => {
    const raw = input({ sections: [{ heading: "A", subtitle: "", places: [{ placeId: "bar", why: "Great drinks", highlight: "rooftop views" }] }] });
    expect(validatePlan(raw, ctx()).plan.sections[0].places[0].highlight).toBeNull();
  });

  it("removes em dashes from everything the model wrote", () => {
    const raw = input({ title: "Sushi — then dancing", sections: [{ heading: "A—B", subtitle: "x — y", places: [{ placeId: "sushi", why: "Calm—then lively", highlight: null }] }] });
    const { plan } = validatePlan(raw, ctx());
    expect(JSON.stringify(plan)).not.toContain("—");
    expect(plan.title).toBe("Sushi, then dancing");
  });

  it("puts back a pinned place the model left out", () => {
    const raw = input({ sections: [{ heading: "Dinner", subtitle: "", places: [{ placeId: "sushi", why: "x", highlight: null }] }], timeline: [] });
    const { plan } = validatePlan(raw, ctx({ pinnedPlaceIds: ["club", "not-allowed"] }));
    const ids = plan.sections.flatMap((s) => s.places.map((p) => p.id));
    expect(ids).toEqual(["sushi", "club"]);
  });
});

describe("validatePlan, day, pins and chat fields", () => {
  const SAT_EVENING_ONLY = [
    { open: { day: 6, hour: 18, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } },
  ];
  const club = place("club", 47.3797, 8.5247, { name: "Hive", periods: SAT_EVENING_ONLY });
  const allowedWithHours: ReadonlyMap<string, PlaceRecord> = new Map([sushi, bar, club].map((p) => [p.id, p]));

  it("uses the day the model names for hours and open status, not the filter fallback", () => {
    const { plan } = validatePlan(
      input({ plannedDay: "Saturday", timeline: [{ time: "23:30", placeId: "club", label: "Dancing" }] }),
      ctx({ allowed: allowedWithHours, plannedJsDay: 4 }),
    );
    expect(plan.dayName).toBe("Saturday");
    const clubCard = plan.sections[2].places[0];
    expect(clubCard.hoursOnPlannedDay).toBe("6:00 PM – 1:00 AM");
    expect(clubCard.plannedTime).toBe("23:30");
    expect(clubCard.openAtPlannedTime).toBe(true);
  });

  it("falls back to the filter day and flags a place closed at its planned time", () => {
    const { plan } = validatePlan(
      input({ plannedDay: null, timeline: [{ time: "23:30", placeId: "club", label: "Dancing" }] }),
      ctx({ allowed: allowedWithHours, plannedJsDay: 4 }),
    );
    expect(plan.dayName).toBe("Thursday");
    expect(plan.sections[2].places[0].openAtPlannedTime).toBe(false);
  });

  it("numbers main picks and letters alternatives, promoting the timeline place", () => {
    const raw = input({
      timeline: [{ time: "22:00", placeId: "bar", label: "Drinks" }],
      sections: [{ heading: "Drinks", subtitle: "", places: [{ placeId: "sushi", why: "a", highlight: null }, { placeId: "bar", why: "b", highlight: null }, { placeId: "club", why: "c", highlight: null }] }],
    });
    const places = validatePlan(raw, ctx()).plan.sections[0].places;
    expect(places.map((p) => [p.id, p.pinLabel, p.isMain])).toEqual([
      ["bar", "1", true],
      ["sushi", "1a", false],
      ["club", "1b", false],
    ]);
  });

  it("passes the chat reply and follow-ups through, cleaned", () => {
    const { plan } = validatePlan(
      input({ reply: "Tram 7 — then walk.", followUps: [{ question: "What music?", options: ["Techno", "Hip-hop"] }] }),
      ctx(),
    );
    expect(plan.reply).toBe("Tram 7, then walk.");
    expect(plan.followUps).toEqual([{ question: "What music?", options: ["Techno", "Hip-hop"] }]);
    expect(validatePlan(input(), ctx()).plan.reply).toBe("Here is a plan with real places from Google Maps.");
  });
});

describe("stripEmDashes", () => {
  it("handles spaced and unspaced dashes", () => {
    expect(stripEmDashes("a — b")).toBe("a, b");
    expect(stripEmDashes("a—b")).toBe("a, b");
  });
});
