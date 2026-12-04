import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredSearch } from "@/lib/agent/loop";
import type { BookingDetection } from "@/lib/booking/types";
import { place } from "./fixtures";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  loadSearch: vi.fn(),
  detectBooking: vi.fn(),
}));

vi.mock("@/lib/ratelimit", () => ({ check: mocks.check, clientIp: () => "203.0.113.9" }));
vi.mock("@/lib/plan/store", () => ({ loadSearch: mocks.loadSearch }));
vi.mock("@/lib/booking/detect", () => ({ detectBooking: mocks.detectBooking }));

import { POST } from "@/app/api/booking/detect/route";

const SEARCH_ID = "3f0e8a52-6f0b-4a53-9a4b-0c1f6f1d2e3a";
const VALID = { searchId: SEARCH_ID, placeId: "p1", date: "2026-12-19", time: "19:30", partySize: 4 };
const ALENO: BookingDetection = { provider: "aleno", bookingUrl: "https://mytools.aleno.me/reservations/v2.0/reservations.html?k=abcd1234", contactHref: null };

function search(websiteUri: string | null): StoredSearch {
  const plan = { searchId: SEARCH_ID, request: "Dinner", location: "Zurich", title: "T", needs: [], reply: "", followUps: [], dayName: "Friday", legs: [], timeline: [], sections: [] };
  return { request: "Dinner", location: "Zurich", plan, places: [{ ...place("p1", 47.37, 8.54), websiteUri }] };
}

function post(body: unknown): NextRequest {
  return new NextRequest("https://app.example/api/booking/detect", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
}

describe("POST /api/booking/detect", () => {
  beforeEach(() => {
    mocks.check.mockResolvedValue({ ok: true, retryAfterS: 0 });
    mocks.loadSearch.mockResolvedValue(search("https://restaurant.example/"));
    mocks.detectBooking.mockResolvedValue(ALENO);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each([
    "not json",
    {},
    { ...VALID, searchId: "abc" },
    { ...VALID, placeId: "" },
    { ...VALID, placeId: "x".repeat(201) },
    { ...VALID, date: "19.12.2026" },
    { ...VALID, time: "7pm" },
    { ...VALID, partySize: 0 },
    { ...VALID, partySize: 21 },
    { ...VALID, partySize: "4" },
    { ...VALID, partySize: undefined },
    { ...VALID, placeId: "p".repeat(150), extra: "x".repeat(1_000) },
  ])("answers 400 for the invalid body %#, before any limit or lookup", async (body) => {
    const response = await POST(post(body));

    expect(response.status).toBe(400);
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.loadSearch).not.toHaveBeenCalled();
  });

  it("answers 429 with Retry-After when the visitor is over the limit", async () => {
    mocks.check.mockResolvedValue({ ok: false, retryAfterS: 42 });

    const response = await POST(post(VALID));

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
    expect(await response.json()).toEqual({ status: "rate_limited", link: null });
    expect(mocks.check).toHaveBeenCalledWith("booking", "203.0.113.9");
    expect(mocks.loadSearch).not.toHaveBeenCalled();
  });

  it("reports an expired search and an unknown place the same way", async () => {
    mocks.loadSearch.mockResolvedValueOnce(null);

    const expired = await POST(post(VALID));
    const unknownPlace = await POST(post({ ...VALID, placeId: "other" }));

    expect(await expired.json()).toEqual({ status: "expired", link: null });
    expect(await unknownPlace.json()).toEqual({ status: "expired", link: null });
    expect(mocks.detectBooking).not.toHaveBeenCalled();
  });

  it("answers ok with no online booking for a place without a website", async () => {
    mocks.loadSearch.mockResolvedValue(search(null));

    const response = await POST(post(VALID));

    expect(await response.json()).toEqual({ status: "ok", link: { provider: "none", label: "no online booking", url: null, contactHref: null, prefilled: [] } });
    expect(mocks.detectBooking).not.toHaveBeenCalled();
  });

  it("reads the website from the saved search and returns the prefilled link", async () => {
    const response = await POST(post({ ...VALID, websiteUri: "https://evil.example/", time: null }));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.detectBooking).toHaveBeenCalledWith({ placeId: "p1", websiteUri: "https://restaurant.example/" });
    expect(await response.json()).toEqual({
      status: "ok",
      link: {
        provider: "aleno",
        label: "aleno",
        url: "https://mytools.aleno.me/reservations/v2.0/reservations.html?k=abcd1234&date=2026-12-19&paxDef=4&direct",
        contactHref: null,
        prefilled: ["date", "partySize"],
      },
    });
  });

  it("accepts a request without a party size and sends none to the booking page", async () => {
    const response = await POST(post({ ...VALID, partySize: null }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.link.url).toBe("https://mytools.aleno.me/reservations/v2.0/reservations.html?k=abcd1234&date=2026-12-19&direct");
    expect(body.link.prefilled).toEqual(["date"]);
  });

  it("answers unavailable when the website could not be read", async () => {
    mocks.detectBooking.mockResolvedValue(null);

    const response = await POST(post(VALID));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "unavailable", link: null });
  });

  it("answers with a generic error and logs the detail when something breaks", async () => {
    mocks.detectBooking.mockRejectedValue(new Error("secret internal detail"));

    const response = await POST(post(VALID));
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ status: "unavailable", link: null });
    expect(text).not.toContain("secret");
    expect(console.error).toHaveBeenCalledWith("booking detect failed", { detail: "secret internal detail" });
  });
});
