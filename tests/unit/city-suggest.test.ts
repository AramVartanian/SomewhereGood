import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ checkCitySearch: vi.fn() }));
vi.mock("@/lib/ratelimit", () => ({ checkCitySearch: mocks.checkCitySearch, clientIp: () => "203.0.113.9" }));

import { POST } from "@/app/api/cities/route";

const fetchMock = vi.fn();

const prediction = (main: string, secondary: string) => ({
  placePrediction: { text: { text: `${main}, ${secondary}` }, structuredFormat: { mainText: { text: main }, secondaryText: { text: secondary } } },
});
const google = (suggestions: unknown[]) => new Response(JSON.stringify({ suggestions }));

function post(body: unknown): NextRequest {
  return new NextRequest("https://app.example/api/cities", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
}

describe("POST /api/cities", () => {
  beforeEach(() => {
    mocks.checkCitySearch.mockResolvedValue({ ok: true, retryAfterS: 0 });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fetchMock.mockReset();
  });

  it("returns Google's cities with region and country", async () => {
    fetchMock.mockResolvedValueOnce(google([prediction("Paris", "France"), prediction("Paris", "TX, USA")]));
    const response = await POST(post({ query: "Paris" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      cities: [
        { location: "paris", name: "Paris", detail: "France" },
        { location: "Paris, TX, USA", name: "Paris", detail: "TX, USA" },
      ],
    });
  });

  it("turns a name with other signs into one the planner accepts", async () => {
    fetchMock.mockResolvedValueOnce(google([prediction("Frankfurt (Oder)", "Germany"), prediction("12345", "Nowhere")]));
    const { cities } = await (await POST(post({ query: "Frankfurt O" }))).json();
    expect(cities[0]).toEqual({ location: "Frankfurt Oder, Germany", name: "Frankfurt (Oder)", detail: "Germany" });
    expect(cities).toHaveLength(1);
  });

  it("asks Google once for the same text", async () => {
    fetchMock.mockResolvedValue(google([prediction("Porto", "Portugal")]));
    await POST(post({ query: "Porto" }));
    await POST(post({ query: " porto " }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each(["not json", {}, { query: "" }, { query: "x" }, { query: "<>12" }, { query: "x".repeat(200) }, { query: 5 }])(
    "answers 400 for %j without asking Google or using the limit",
    async (body) => {
      expect((await POST(post(body))).status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(mocks.checkCitySearch).not.toHaveBeenCalledWith(undefined);
    },
  );

  it("answers 429 with a wait when the limit is reached", async () => {
    mocks.checkCitySearch.mockResolvedValue({ ok: false, retryAfterS: 60 });
    const response = await POST(post({ query: "Oslo" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 502 without Google's details when the lookup fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response("secret detail", { status: 403 }));
    const response = await POST(post({ query: "Bergen" }));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret");
  });
});
