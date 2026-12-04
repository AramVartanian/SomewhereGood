import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPlace, isValidPlaceId } from "@/lib/places/client";
import { DETAILS_FIELD_MASK, SEARCH_FIELD_MASK } from "@/lib/places/fieldMask";
import { PlacesError } from "@/lib/places/types";
import { rawPlace } from "./fixtures";

describe("getPlace", () => {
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

  it("asks Place Details for the id with the key and the details mask", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(rawPlace())));

    const record = await getPlace("ChIJsushi1");

    expect(record).toMatchObject({ id: "ChIJsushi1", name: "Sushi Ko", rating: 4.6 });
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("https://places.googleapis.com/v1/places/ChIJsushi1?languageCode=en");
    expect(init.headers).toEqual({ "X-Goog-Api-Key": "server-key", "X-Goog-FieldMask": DETAILS_FIELD_MASK });
  });

  it("answers null when Google does not know the place", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    expect(await getPlace("ChIJgone")).toBeNull();
  });

  it("answers null for a permanently closed place", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(rawPlace({ businessStatus: "CLOSED_PERMANENTLY" }))));
    expect(await getPlace("ChIJsushi1")).toBeNull();
  });

  it("throws on other failures without echoing Google's body", async () => {
    fetchMock.mockResolvedValueOnce(new Response("secret details", { status: 503 }));
    const error = await getPlace("ChIJsushi1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PlacesError);
    expect((error as PlacesError).message).not.toContain("secret");
  });

  it.each(["", "../places:searchText", "a/b", "id?x=1", "x".repeat(301)])("refuses the malformed id %j without calling Google", async (id) => {
    expect(await getPlace(id)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates id shapes", () => {
    expect(isValidPlaceId("ChIJN1t_tDeuEmsRUsoyG83frY4")).toBe(true);
    expect(isValidPlaceId("ChIJ N1")).toBe(false);
  });

  it("uses the search fields without the places prefix", () => {
    expect(DETAILS_FIELD_MASK.split(",")).toEqual(SEARCH_FIELD_MASK.split(",").map((f) => f.slice("places.".length)));
    expect(DETAILS_FIELD_MASK).not.toContain("places.");
  });
});
