import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECORDS, REQUEST_TEXT, samplePlan } from "./share-fixtures";

const mocks = vi.hoisted(() => ({ check: vi.fn(), loadSearch: vi.fn() }));

vi.mock("@/lib/ratelimit", () => ({ check: mocks.check, clientIp: () => "203.0.113.9" }));
vi.mock("@/lib/plan/store", () => ({ loadSearch: mocks.loadSearch }));

import { POST } from "@/app/api/share/route";
import { kv } from "@/lib/redis";

const SEARCH_ID = "3f0e8a52-6f0b-4a53-9a4b-0c1f6f1d2e3a";

function post(body: unknown): NextRequest {
  return new NextRequest("https://app.example/api/share", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
}

describe("POST /api/share", () => {
  beforeEach(() => {
    mocks.check.mockResolvedValue({ ok: true, retryAfterS: 0 });
    mocks.loadSearch.mockResolvedValue({ request: REQUEST_TEXT, location: "zurich", plan: samplePlan(), places: RECORDS });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it.each(["not json", {}, { searchId: "abc" }, { searchId: SEARCH_ID, extra: 1 }, { searchId: SEARCH_ID.padEnd(300, " ") }])(
    "answers 400 for the invalid body %#, before the limit",
    async (body) => {
      const response = await POST(post(body));
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ ok: false, reason: "bad_request" });
      expect(mocks.check).not.toHaveBeenCalled();
    },
  );

  it("is rate limited per visitor in the share bucket", async () => {
    mocks.check.mockResolvedValue({ ok: false, retryAfterS: 30 });
    const response = await POST(post({ searchId: SEARCH_ID }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("30");
    expect(mocks.check).toHaveBeenCalledWith("share", "203.0.113.9");
    expect(mocks.loadSearch).not.toHaveBeenCalled();
  });

  it("says when the saved plan has expired", async () => {
    mocks.loadSearch.mockResolvedValue(null);
    const response = await POST(post({ searchId: SEARCH_ID }));
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ ok: false, reason: "expired" });
  });

  it("stores a skeleton without the request or place names and returns the link", async () => {
    const response = await POST(post({ searchId: SEARCH_ID }));
    const body = (await response.json()) as { ok: true; id: string; path: string };

    expect(response.status).toBe(200);
    expect(body.path).toBe(`/p/${body.id}`);
    const stored = JSON.stringify(await kv().get(`share:${body.id}`));
    expect(stored).toContain("A quiet birthday dinner");
    expect(stored).not.toContain(REQUEST_TEXT);
    expect(stored).not.toContain("Kronenhalle");
  });

  it("gives the same link for the same plan every time", async () => {
    const otherSearch = "4a1f9b63-7a1c-4b64-8b5c-1d2a7a2e3f4b";
    const first = (await (await POST(post({ searchId: otherSearch }))).json()) as { id: string };
    const second = (await (await POST(post({ searchId: otherSearch }))).json()) as { id: string };
    expect(second.id).toBe(first.id);
    expect(await kv().get(`share-by-search:${otherSearch}`)).toBe(first.id);
  });

  it("makes a new link when the earlier one has expired", async () => {
    const otherSearch = "5b2a0c74-8b2d-4c75-9c6d-2e3b8b3f4a5c";
    await kv().set(`share-by-search:${otherSearch}`, "goneGoneGone", 60);
    const body = (await (await POST(post({ searchId: otherSearch }))).json()) as { id: string };
    expect(body.id).not.toBe("goneGoneGone");
  });

  it("answers 500 when storage fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.loadSearch.mockRejectedValue(new Error("redis down"));
    const response = await POST(post({ searchId: SEARCH_ID }));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unavailable" });
  });
});
