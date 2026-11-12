import { describe, expect, it } from "vitest";
import { EMPTY_CONTEXT, fromSearchParams, toPlanUrl } from "@/lib/plan/url";
import { labelOf, WHO_OPTIONS } from "@/lib/plan/options";

describe("plan url", () => {
  it("round-trips a request with context", () => {
    const url = toPlanUrl("Sushi then clubbing", "Zurich", { ...EMPTY_CONTEXT, who: "friends", size: 3, budget: "999", when: "tonight" });
    const body = fromSearchParams(new URL(url, "http://x").searchParams);
    expect(body).toEqual({
      request: "Sushi then clubbing",
      location: "Zurich",
      context: { who: "friends", size: 3, budget: "999", when: "tonight", distance: null, energy: null },
    });
  });

  it("ignores tampered values and defaults the location", () => {
    const body = fromSearchParams(new URLSearchParams("q=Coffee date&who=boss&size=99&budget=5&loc="));
    expect(body?.location).toBe("Zurich");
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
