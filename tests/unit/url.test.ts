import { describe, expect, it } from "vitest";
import { EMPTY_CONTEXT, fromSearchParams, readPlanRequest, startPlan, toPlanUrl, markStarted, saveDraft, takeDraft } from "@/lib/plan/url";
import { planIdFromPath } from "@/lib/plans/id";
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
    expect(body?.location).toBe("new-york");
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

  const none = new URLSearchParams("");

  it("gives every plan its own address and keeps the request out of it", () => {
    const storage = memoryStorage();
    const href = startPlan("Coffee date on Sunday", "Zurich", { ...EMPTY_CONTEXT, who: "partner" }, storage);
    const planId = planIdFromPath(href);
    expect(planId).not.toBeNull();
    expect(readPlanRequest(href, none, storage)).toEqual({
      planId,
      body: { request: "Coffee date on Sunday", location: "zurich", context: { ...EMPTY_CONTEXT, who: "partner" } },
      isNew: true,
      ownWords: false,
    });
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, storage)).not.toBe(href);
  });

  it("asks the planner only once: after the start the address just opens the plan", () => {
    const storage = memoryStorage();
    const href = startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, storage, true);
    markStarted(storage, readPlanRequest(href, none, storage)!);
    expect(readPlanRequest(href, none, storage)).toMatchObject({ isNew: false, ownWords: true, body: { request: "Coffee date" } });
  });

  it("opens a plan this tab did not make, without a request", () => {
    const storage = memoryStorage();
    startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, storage);
    const other = "22222222-2222-4222-8222-222222222222";
    expect(readPlanRequest(`/plan/${other}`, none, storage)).toEqual({ planId: other, body: null, isNew: false, ownWords: false });
  });

  it("keeps the own-words flag in the URL fallback and never trusts a bare old link", () => {
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, null, true)).toBe("/plan?q=Coffee+date&loc=zurich&own=1");
    expect(readPlanRequest("/plan", new URLSearchParams("q=Coffee+date&own=1"), null)?.ownWords).toBe(true);
    expect(readPlanRequest("/plan", new URLSearchParams("q=Coffee+date"), null)?.ownWords).toBe(false);
  });

  it("falls back to the URL when storage is unavailable", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, broken)).toBe("/plan?q=Coffee+date&loc=zurich");
    expect(startPlan("Coffee date", "Zurich", EMPTY_CONTEXT, null)).toBe("/plan?q=Coffee+date&loc=zurich");
  });

  it("still accepts old links, as a new plan", () => {
    expect(readPlanRequest("/plan", new URLSearchParams("q=Sushi+tonight&loc=Zurich"), memoryStorage())).toMatchObject({ isNew: true, body: { request: "Sushi tonight" } });
  });

  it("returns nothing when there is no request anywhere", () => {
    expect(readPlanRequest("/plan", none, memoryStorage())).toBeNull();
    expect(readPlanRequest("/plan", none, null)).toBeNull();
  });
});

describe("a draft from a saved place", () => {
  it("is read once", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    saveDraft(storage, { location: "zurich", text: "A day around Fixture Sushi" });
    expect(takeDraft(storage)).toEqual({ location: "zurich", text: "A day around Fixture Sushi" });
    expect(takeDraft(storage)).toBeNull();
    data.set("sg:draft", "{oops");
    expect(takeDraft(storage)).toBeNull();
  });
});
