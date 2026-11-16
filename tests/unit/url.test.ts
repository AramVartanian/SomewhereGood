import { describe, expect, it } from "vitest";
import { EMPTY_CONTEXT, fromSearchParams, readPlanRequest, startPlan, toPlanUrl } from "@/lib/plan/url";
import { labelOf, WHO_OPTIONS } from "@/lib/plan/options";

describe("plan url", () => {
  it("round-trips a request with context", () => {
    const url = toPlanUrl("Sushi then clubbing", "Zurich", { ...EMPTY_CONTEXT, who: "friends", size: 3, budget: "999", when: "tonight" });
    const body = fromSearchParams(new URL(url, "http://x").searchParams);
    expect(body).toEqual({
      request: "Sushi then clubbing",
      location: "zurich",
      context: { who: "friends", size: 3, budget: "999", when: "tonight", distance: null, energy: null },
    });
  });

  it("ignores tampered values and defaults the location", () => {
    const body = fromSearchParams(new URLSearchParams("q=Coffee date&who=boss&size=99&budget=5&loc="));
    expect(body?.location).toBe("zurich");
    expect(body?.context).toEqual(EMPTY_CONTEXT);
  });

  it("rejects a missing or tiny request", () => {
    expect(fromSearchParams(new URLSearchParams("loc=Zurich"))).toBeNull();
    expect(fromSearchParams(new URLSearchParams("q=a"))).toBeNull();
  });

  it("looks up option labels", () => {
    expect(labelOf(WHO_OPTIONS, "kids")).toBe("Family with kids");
    expect(labelOf(WHO_OPTIONS, null)).toBeNull();
  });
});

describe("plan hand-off without the URL", () => {
  function memoryStorage() {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  }

  it("keeps the request out of the address bar", () => {
    const storage = memoryStorage();
    const href = startPlan("Coffee date on Sunday", "Zurich", { ...EMPTY_CONTEXT, who: "partner" }, storage);
    expect(href).toBe("/plan");
    expect(readPlanRequest(new URLSearchParams(""), storage)).toEqual({
      body: { request: "Coffee date on Sunday", location: "zurich", context: { ...EMPTY_CONTEXT, who: "partner" } },
      fromUrl: false,
      ownWords: false,
    });
  });

  it("remembers whether the request was typed by the person or built from the taps", () => {
    const storage = memoryStorage();
    startPlan("Sushi then cocktails", "Zurich", EMPTY_CONTEXT, storage, true);
    expect(readPlanRequest(new URLSearchParams(""), storage).ownWords).toBe(true);
    startPlan("Friends, 3 people. When: Tonight.", "Zurich", EMPTY_CONTEXT, storage);
    expect(readPlanRequest(new URLSearchParams(""), storage).ownWords).toBe(false);
  });

  it("keeps the own-words flag in the URL fallback and never trusts a bare old link", () => {
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, null, true)).toBe("/plan?q=Coffee+date&loc=zurich&own=1");
    expect(readPlanRequest(new URLSearchParams("q=Coffee+date&own=1"), null).ownWords).toBe(true);
    expect(readPlanRequest(new URLSearchParams("q=Coffee+date"), null).ownWords).toBe(false);
  });

  it("falls back to the URL when storage is unavailable", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, broken)).toBe("/plan?q=Coffee+date&loc=zurich");
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, null)).toBe("/plan?q=Coffee+date&loc=zurich");
  });

  it("still accepts old links and remembers them for a reload", () => {
    const storage = memoryStorage();
    const result = readPlanRequest(new URLSearchParams("q=Sushi+tonight&loc=Zurich"), storage);
    expect(result.fromUrl).toBe(true);
    expect(result.body?.request).toBe("Sushi tonight");
    expect(readPlanRequest(new URLSearchParams(""), storage).body?.request).toBe("Sushi tonight");
  });

  it("returns nothing when there is no request anywhere", () => {
    expect(readPlanRequest(new URLSearchParams(""), memoryStorage()).body).toBeNull();
    expect(readPlanRequest(new URLSearchParams(""), null).body).toBeNull();
  });
});
