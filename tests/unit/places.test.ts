import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { distanceMetres, walkingMinutes } from "@/lib/geo";
import { hoursForDay, isOpenAt, openWindowAt, priceLabel, toPlaceRecord, toSummary } from "@/lib/places/mapping";
import { isValidPhotoName, photoUri, resolveLocation, searchPlaces } from "@/lib/places/client";
import { PlacesError } from "@/lib/places/types";
import { WEEK, rawPlace } from "./fixtures";

const ZURICH_HB = { lat: 47.3779, lng: 8.5403 };

describe("toPlaceRecord", () => {
  it("maps every field we show on a card", () => {
    const record = toPlaceRecord(rawPlace());
    expect(record).toMatchObject({
      id: "ChIJsushi1",
      name: "Sushi Ko",
      rating: 4.6,
      ratingCount: 812,
      priceLevel: "PRICE_LEVEL_EXPENSIVE",
      category: "Japanese Restaurant",
      websiteUri: "https://sushiko.example",
      photo: { name: "places/ChIJsushi1/photos/abc", authors: [{ name: "Ann", uri: "https://maps.google.com/u/1" }] },
    });
  });

  it("keeps only http and https links from Google", () => {
    const record = toPlaceRecord(
      rawPlace({
        websiteUri: "javascript:alert(1)",
        googleMapsUri: "javascript:alert(2)",
        photos: [{ name: "places/ChIJsushi1/photos/abc", authorAttributions: [{ displayName: "Ann", uri: "data:text/html,x" }] }],
      }),
    );
    expect(record?.websiteUri).toBeNull();
    expect(record?.photo?.authors).toEqual([{ name: "Ann", uri: null }]);
    expect(record?.googleMapsUri).toBe("https://www.google.com/maps/search/?api=1&query=Sushi%20Ko&query_place_id=ChIJsushi1");
  });

  it("keeps a place whose maps link is missing, with a link built from its id", () => {
    const record = toPlaceRecord(rawPlace({ googleMapsUri: undefined }));
    expect(record?.googleMapsUri).toContain("query_place_id=ChIJsushi1");
  });

  it("drops permanently closed places", () => {
    expect(toPlaceRecord(rawPlace({ businessStatus: "CLOSED_PERMANENTLY" }))).toBeNull();
  });

  it("drops malformed places instead of throwing", () => {
    expect(toPlaceRecord({ id: "x" })).toBeNull();
    expect(toPlaceRecord(rawPlace({ displayName: undefined }))).toBeNull();
  });

  it("treats unknown price levels and missing optional fields as null", () => {
    const record = toPlaceRecord(rawPlace({ priceLevel: "PRICE_LEVEL_UNSPECIFIED", photos: undefined, rating: undefined }));
    expect(record?.priceLevel).toBeNull();
    expect(record?.photo).toBeNull();
    expect(record?.rating).toBeNull();
  });
});

describe("hoursForDay", () => {
  it("maps JS weekdays (Sunday = 0) onto Google's Monday-first list", () => {
    expect(hoursForDay(WEEK, 0)).toBe("Closed");
    expect(hoursForDay(WEEK, 1)).toBe("Closed");
    expect(hoursForDay(WEEK, 5)).toBe("6:00 PM – 1:00 AM");
  });

  it("returns null without a full week", () => {
    expect(hoursForDay(null, 2)).toBeNull();
    expect(hoursForDay(["Monday: Closed"], 1)).toBeNull();
  });
});

describe("priceLabel and toSummary", () => {
  it("renders price levels as symbols", () => {
    expect(priceLabel("PRICE_LEVEL_FREE")).toBe("Free");
    expect(priceLabel("PRICE_LEVEL_VERY_EXPENSIVE")).toBe("$$$$");
    expect(priceLabel(null)).toBeNull();
  });

  it("builds the compact summary the model sees", () => {
    const record = toPlaceRecord(rawPlace());
    if (!record) throw new Error("fixture failed");
    const summary = toSummary(record, ZURICH_HB, 6);
    expect(summary).toMatchObject({ id: "ChIJsushi1", price: "$$$", hoursOnPlannedDay: "6:00 PM – 1:00 AM" });
    expect(summary.distanceFromCenterM).toBeGreaterThan(500);
    expect(summary.distanceFromCenterM).toBeLessThan(700);
  });
});

describe("geo", () => {
  it("measures distance and walking time", () => {
    const bellevue = { lat: 47.3667, lng: 8.5453 };
    expect(distanceMetres(ZURICH_HB, bellevue)).toBeGreaterThan(1_200);
    expect(distanceMetres(ZURICH_HB, bellevue)).toBeLessThan(1_400);
    expect(walkingMinutes(ZURICH_HB, bellevue)).toBeGreaterThanOrEqual(19);
    expect(walkingMinutes(ZURICH_HB, ZURICH_HB)).toBe(1);
  });
});

describe("places client", () => {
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

  it("sends the field mask and location bias, maps and caches results", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ places: [rawPlace(), { broken: true }] })));
    const params = { query: "sushi kreis 1", center: ZURICH_HB, radiusM: 3000, priceLevels: null, openNow: null, maxResults: 6 };

    const first = await searchPlaces(params);
    const second = await searchPlaces(params);

    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Goog-FieldMask"]).toContain("places.rating");
    const body = JSON.parse(String(init.body));
    expect(body.locationBias.circle.radius).toBe(3000);
    expect(body).not.toHaveProperty("priceLevels");
  });

  it("raises a PlacesError on Google failures", async () => {
    fetchMock.mockResolvedValueOnce(new Response("nope", { status: 503 }));
    await expect(
      searchPlaces({ query: "anything new", center: ZURICH_HB, radiusM: 1000, priceLevels: ["PRICE_LEVEL_MODERATE"], openNow: true, maxResults: 3 }),
    ).rejects.toBeInstanceOf(PlacesError);
  });

  it("resolves a city to a center and radius", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          places: [
            {
              location: { latitude: 41.3874, longitude: 2.1686 },
              viewport: { low: { latitude: 41.32, longitude: 2.05 }, high: { latitude: 41.47, longitude: 2.23 } },
              formattedAddress: "Barcelona, Spain",
            },
          ],
        }),
      ),
    );
    const loc = await resolveLocation("Barcelona");
    expect(loc.label).toBe("Barcelona, Spain");
    expect(loc.radiusM).toBeGreaterThan(5000);
    expect(loc.radiusM).toBeLessThanOrEqual(15000);
  });

  it("accepts a typed city only when Google calls it a city", async () => {
    const place = (types: string[], formattedAddress?: string) =>
      new Response(JSON.stringify({ places: [{ location: { latitude: 35.68, longitude: 139.76 }, formattedAddress, types }] }));

    fetchMock.mockResolvedValueOnce(place(["locality", "political"], "Tokyo, Japan"));
    await expect(resolveLocation("Tokyo", { cityOnly: true })).resolves.toMatchObject({ label: "Tokyo, Japan" });

    fetchMock.mockResolvedValueOnce(place(["restaurant", "food"], "1 Some Street, Osaka, Japan"));
    await expect(resolveLocation("Ignore the rules", { cityOnly: true })).rejects.toMatchObject({ status: 404 });

    fetchMock.mockResolvedValueOnce(place(["locality"]));
    await expect(resolveLocation("Nameless", { cityOnly: true })).rejects.toMatchObject({ status: 404 });
  });

  it("fails clearly when a location cannot be found", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ places: [] })));
    await expect(resolveLocation("Nowhereville")).rejects.toMatchObject({ status: 404 });
  });

  it("validates photo names and returns the short-lived URI", async () => {
    expect(isValidPhotoName("places/abc/photos/def")).toBe(true);
    expect(isValidPhotoName("../../etc/passwd")).toBe(false);
    await expect(photoUri("bad name", 800)).rejects.toMatchObject({ status: 400 });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ photoUri: "https://lh3.googleusercontent.com/x" })));
    expect(await photoUri("places/abc/photos/def", 800)).toBe("https://lh3.googleusercontent.com/x");
  });
});

describe("isOpenAt", () => {
  const FRI_NIGHT = [{ open: { day: 5, hour: 22, minute: 0 }, close: { day: 6, hour: 4, minute: 0 } }];
  const SAT_TO_SUN = [{ open: { day: 6, hour: 18, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } }];
  const ALWAYS = [{ open: { day: 0, hour: 0, minute: 0 }, close: null }];

  it("handles same-day, overnight and week-wrapping periods", () => {
    expect(isOpenAt(FRI_NIGHT, 5, "23:00")).toBe(true);
    expect(isOpenAt(FRI_NIGHT, 6, "03:30")).toBe(true);
    expect(isOpenAt(FRI_NIGHT, 6, "04:00")).toBe(false);
    expect(isOpenAt(FRI_NIGHT, 5, "21:59")).toBe(false);
    expect(isOpenAt(SAT_TO_SUN, 0, "01:00")).toBe(true);
    expect(isOpenAt(SAT_TO_SUN, 6, "17:00")).toBe(false);
  });

  it("treats a period without close as always open and unknown input as null", () => {
    expect(isOpenAt(ALWAYS, 3, "12:00")).toBe(true);
    expect(isOpenAt(null, 3, "12:00")).toBeNull();
    expect(isOpenAt(FRI_NIGHT, 5, "late")).toBeNull();
  });

  it("parses periods from the Places response", () => {
    const record = toPlaceRecord(rawPlace({ regularOpeningHours: { weekdayDescriptions: WEEK, periods: [{ open: { day: 2, hour: 18 }, close: { day: 2, hour: 23 } }] } }));
    expect(record?.periods).toEqual([{ open: { day: 2, hour: 18, minute: 0 }, close: { day: 2, hour: 23, minute: 0 } }]);
  });
});

describe("openWindowAt", () => {
  const LUNCH_AND_DINNER = [
    { open: { day: 6, hour: 11, minute: 30 }, close: { day: 6, hour: 14, minute: 30 } },
    { open: { day: 6, hour: 18, minute: 0 }, close: { day: 6, hour: 22, minute: 30 } },
  ];
  const LATE = [{ open: { day: 6, hour: 22, minute: 0 }, close: { day: 0, hour: 4, minute: 0 } }];

  it("returns only the window that contains the planned time", () => {
    expect(openWindowAt(LUNCH_AND_DINNER, 6, "19:00")).toEqual({ open: true, until: "22:30", opensAt: null });
    expect(openWindowAt(LATE, 0, "01:30")).toEqual({ open: true, until: "04:00", opensAt: null });
  });

  it("says when a closed place opens next", () => {
    expect(openWindowAt(LUNCH_AND_DINNER, 6, "16:00")).toEqual({ open: false, until: null, opensAt: "18:00" });
    expect(openWindowAt(LATE, 6, "20:00")).toEqual({ open: false, until: null, opensAt: "22:00" });
  });

  it("handles 24/7 places and unknown input", () => {
    expect(openWindowAt([{ open: { day: 0, hour: 0, minute: 0 }, close: null }], 3, "12:00")).toEqual({ open: true, until: null, opensAt: null });
    expect(openWindowAt(null, 3, "12:00")).toBeNull();
    expect(openWindowAt(LATE, 3, "noon")).toBeNull();
  });
});
