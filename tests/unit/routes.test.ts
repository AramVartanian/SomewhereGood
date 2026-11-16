import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeLeg, departureFor, fallbackLeg, mergeSegments } from "@/lib/routes/client";
import { describeLeg, legChip, segmentLabel } from "@/lib/routes/describe";
import { decodePolyline, encodePolyline } from "@/lib/routes/polyline";
import { addLegs, routeStops } from "@/lib/plan/legs";
import type { RouteLeg, RouteSegment } from "@/lib/routes/types";
import type { Plan } from "@/lib/plan/types";

const BELLEVUE = { lat: 47.3667, lng: 8.5453 };
const RIETBERG = { lat: 47.3582, lng: 8.5311 };
const NEARBY = { lat: 47.3672, lng: 8.5462 };

const walk = (minutes: number): RouteSegment => ({ mode: "walk", minutes, paths: ["a"], line: null, color: null, fromStop: null, toStop: null, stops: null });
const tram: RouteSegment = { mode: "tram", minutes: 9, paths: ["b"], line: "7", color: "#e2001a", fromStop: "Museum Rietberg", toStop: "Bellevue", stops: 4 };

describe("polyline", () => {
  it("round-trips points, including negative deltas", () => {
    const points = [BELLEVUE, RIETBERG, { lat: -33.86, lng: 151.21 }];
    expect(decodePolyline(encodePolyline(points))).toEqual(points);
  });

  it("decodes Google's documented example", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });
});

describe("leg text", () => {
  const transitLeg: RouteLeg = { fromPlaceId: "a", toPlaceId: "b", mode: "transit", minutes: 15, segments: [walk(3), tram, walk(3)], estimated: false };

  it("describes walking and transit legs like a local would", () => {
    expect(describeLeg({ ...transitLeg, mode: "walk", minutes: 8, segments: [walk(8)] })).toBe("8 min walk");
    expect(describeLeg(transitLeg)).toBe("Tram 7 from Museum Rietberg to Bellevue · 15 min, then 3 min walk");
    expect(describeLeg({ ...transitLeg, segments: [tram, { ...tram, mode: "bus", line: "33" }] })).toBe("Tram 7 from Museum Rietberg to Bellevue · 15 min, 1 change");
    expect(describeLeg(fallbackLeg("a", "b", BELLEVUE, NEARBY))).toMatch(/min walk \(approx\.\)$/);
  });

  it("makes short chips and segment labels", () => {
    expect(legChip(transitLeg)).toBe("Tram 7 · 15 min");
    expect(legChip({ ...transitLeg, mode: "walk", minutes: 6 })).toBe("6 min walk");
    expect(segmentLabel(tram)).toBe("Tram 7 · 9 min");
    expect(segmentLabel(walk(4))).toBe("4 min walk");
  });

  it("merges consecutive walking steps", () => {
    expect(mergeSegments([walk(1), walk(2), tram, walk(3), walk(1)]).map((s) => [s.mode, s.minutes, s.paths.length])).toEqual([
      ["walk", 3, 2],
      ["tram", 9, 1],
      ["walk", 4, 2],
    ]);
  });
});

describe("departureFor", () => {
  const fridayNoon = new Date("2026-11-13T11:00:00Z");

  it("builds the next matching Zurich time", () => {
    expect(departureFor("Saturday", "22:00", fridayNoon)).toBe("2026-11-14T21:00:00.000Z");
    expect(departureFor("Friday", "19:30", fridayNoon)).toBe("2026-11-13T18:30:00.000Z");
    expect(departureFor("Friday", "09:00", fridayNoon)).toBe("2026-11-20T08:00:00.000Z");
  });

  it("returns null for unusable input", () => {
    expect(departureFor("Someday", "10:00", fridayNoon)).toBeNull();
    expect(departureFor("Friday", "late", fridayNoon)).toBeNull();
  });
});

describe("computeLeg", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "server-key");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("walks short distances", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ routes: [{ duration: "240s", legs: [{ steps: [{ travelMode: "WALK", staticDuration: "120s", polyline: { encodedPolyline: "x" } }, { travelMode: "WALK", staticDuration: "120s" }] }] }] })),
    );
    const leg = await computeLeg({ fromPlaceId: "a", toPlaceId: "b", from: BELLEVUE, to: NEARBY, departureTime: null });
    expect(leg).toMatchObject({ mode: "walk", minutes: 4, estimated: false });
    expect(JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body)).travelMode).toBe("WALK");
  });

  it("takes transit for longer legs and maps the tram details", async () => {
    const far = { lat: 47.39, lng: 8.5 };
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          routes: [
            {
              duration: "900s",
              legs: [
                {
                  steps: [
                    { travelMode: "WALK", staticDuration: "180s" },
                    {
                      travelMode: "TRANSIT",
                      staticDuration: "540s",
                      polyline: { encodedPolyline: "y" },
                      transitDetails: {
                        stopCount: 4,
                        stopDetails: { departureStop: { name: "Museum Rietberg" }, arrivalStop: { name: "Bellevue" } },
                        transitLine: { nameShort: "7", color: "#e2001a", vehicle: { type: "TRAM" } },
                      },
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ),
    );
    const leg = await computeLeg({ fromPlaceId: "a", toPlaceId: "b", from: RIETBERG, to: far, departureTime: "2026-11-14T21:00:00.000Z" });
    expect(leg.mode).toBe("transit");
    expect(leg.segments[1]).toMatchObject({ mode: "tram", line: "7", fromStop: "Museum Rietberg", toStop: "Bellevue", stops: 4 });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ travelMode: "TRANSIT", departureTime: "2026-11-14T21:00:00.000Z" });
  });

  it("falls back to the estimate when Google fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    const leg = await computeLeg({ fromPlaceId: "x", toPlaceId: "y", from: { lat: 47.1, lng: 8.1 }, to: { lat: 47.11, lng: 8.11 }, departureTime: null });
    expect(leg.estimated).toBe(true);
  });
});

describe("addLegs", () => {
  const basePlan = (timeline: Plan["timeline"]): Plan => ({
    searchId: "s",
    request: "r",
    location: "Zurich",
    title: "t",
    needs: [],
    reply: "",
    followUps: [],
    dayName: "Saturday",
    legs: [],
    timeline,
    sections: [
      {
        heading: "h",
        subtitle: "",
        places: [
          { id: "a", lat: BELLEVUE.lat, lng: BELLEVUE.lng } as Plan["sections"][number]["places"][number],
          { id: "b", lat: RIETBERG.lat, lng: RIETBERG.lng } as Plan["sections"][number]["places"][number],
        ],
      },
    ],
  });
  const stop = (placeId: string, time: string) => ({ time, label: "", placeId, placeName: placeId, number: 1, minutesFromPrevious: null });

  it("routes consecutive stops and updates the timeline minutes", async () => {
    const compute = vi.fn(async (req: { fromPlaceId: string; toPlaceId: string }) => ({ ...fallbackLeg(req.fromPlaceId, req.toPlaceId, BELLEVUE, RIETBERG), minutes: 12, estimated: false }));
    const plan = await addLegs(basePlan([stop("a", "19:00"), stop("b", "21:00")]), compute, () => "2026-11-14T18:00:00.000Z");
    expect(compute).toHaveBeenCalledWith(expect.objectContaining({ fromPlaceId: "a", toPlaceId: "b", departureTime: "2026-11-14T18:00:00.000Z" }));
    expect(plan.legs).toHaveLength(1);
    expect(plan.timeline[1].minutesFromPrevious).toBe(12);
  });

  it("skips plans with a single stop", async () => {
    const compute = vi.fn();
    const plan = await addLegs(basePlan([]), compute, () => null);
    expect(compute).not.toHaveBeenCalled();
    expect(plan.legs).toEqual([]);
  });

  const place = (id: string, at: { lat: number; lng: number }, isMain: boolean) => ({ id, lat: at.lat, lng: at.lng, isMain }) as Plan["sections"][number]["places"][number];
  const sectionsPlan = (headings: [string, string]): Plan => ({
    ...basePlan([]),
    sections: [
      { heading: headings[0], subtitle: "", places: [place("a", BELLEVUE, true), place("a2", NEARBY, false)] },
      { heading: headings[1], subtitle: "", places: [place("b", RIETBERG, true)] },
    ],
  });

  it("routes the main picks in section order when the plan has no timeline", async () => {
    const compute = vi.fn(async (req: { fromPlaceId: string; toPlaceId: string }) => fallbackLeg(req.fromPlaceId, req.toPlaceId, BELLEVUE, RIETBERG));
    const plan = await addLegs(sectionsPlan(["Japanese dinner", "Drinks"]), compute, () => "unused");
    expect(compute).toHaveBeenCalledTimes(1);
    expect(compute).toHaveBeenCalledWith(expect.objectContaining({ fromPlaceId: "a", toPlaceId: "b", departureTime: null }));
    expect(plan.legs).toHaveLength(1);
    expect(plan.timeline).toEqual([]);
  });

  it("draws no route across the days of a multi-day plan", async () => {
    const compute = vi.fn();
    const plan = await addLegs(sectionsPlan(["Day 1: Old town", "Day 2: Lake"]), compute, () => null);
    expect(compute).not.toHaveBeenCalled();
    expect(plan.legs).toEqual([]);
  });

  it("prefers the timeline stops over the section order", () => {
    const plan = { ...sectionsPlan(["Dinner", "Drinks"]), timeline: [stop("b", "19:00"), stop("a", "21:00")] };
    expect(routeStops(plan).map((s) => s.placeId)).toEqual(["b", "a"]);
  });
});
