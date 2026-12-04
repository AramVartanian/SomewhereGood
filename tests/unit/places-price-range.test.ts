import { describe, expect, it } from "vitest";
import { SEARCH_FIELD_MASK } from "@/lib/places/fieldMask";
import { toPlaceRecord } from "@/lib/places/mapping";
import { parsePriceRange } from "@/lib/places/priceRange";
import { validatePlan } from "@/lib/agent/validate";
import { place, rawPlace } from "./fixtures";

const chf = (units: string, nanos?: number) => ({ currencyCode: "CHF", units, ...(nanos === undefined ? {} : { nanos }) });

describe("parsePriceRange", () => {
  it("reads Google's start and end price in CHF", () => {
    expect(parsePriceRange({ startPrice: chf("20"), endPrice: chf("40") })).toEqual({ minChf: 20, maxChf: 40 });
  });

  it("adds nanos and accepts numeric units", () => {
    expect(parsePriceRange({ startPrice: chf("12", 500_000_000), endPrice: { currencyCode: "chf", units: 30 } })).toEqual({ minChf: 12.5, maxChf: 30 });
  });

  it("keeps a range with no upper bound", () => {
    expect(parsePriceRange({ startPrice: chf("100") })).toEqual({ minChf: 100, maxChf: null });
  });

  it("keeps a range with only an upper bound", () => {
    expect(parsePriceRange({ endPrice: chf("30") })).toEqual({ minChf: null, maxChf: 30 });
  });

  it("drops other currencies", () => {
    expect(parsePriceRange({ startPrice: { currencyCode: "EUR", units: "20" }, endPrice: { currencyCode: "EUR", units: "40" } })).toBeNull();
    expect(parsePriceRange({ startPrice: chf("20"), endPrice: { currencyCode: "USD", units: "40" } })).toBeNull();
  });

  it("parses absent, empty or odd shapes to null", () => {
    expect(parsePriceRange(undefined)).toBeNull();
    expect(parsePriceRange(null)).toBeNull();
    expect(parsePriceRange({})).toBeNull();
    expect(parsePriceRange("CHF 20")).toBeNull();
    expect(parsePriceRange({ startPrice: { units: "20" } })).toBeNull();
    expect(parsePriceRange({ startPrice: chf("abc") })).toBeNull();
    expect(parsePriceRange({ startPrice: chf("0") })).toBeNull();
    expect(parsePriceRange({ startPrice: chf("-5"), endPrice: chf("-1") })).toBeNull();
    expect(parsePriceRange({ startPrice: chf("50"), endPrice: chf("20") })).toBeNull();
  });
});

describe("priceRange through the pipeline", () => {
  it("is requested in the search field mask", () => {
    expect(SEARCH_FIELD_MASK.split(",")).toContain("places.priceRange");
  });

  it("is parsed into the place record", () => {
    expect(toPlaceRecord(rawPlace({ priceRange: { startPrice: chf("30"), endPrice: chf("60") } }))?.priceRange).toEqual({ minChf: 30, maxChf: 60 });
  });

  it("is null without the field and never drops the place for an odd shape", () => {
    expect(toPlaceRecord(rawPlace())?.priceRange).toBeNull();
    const record = toPlaceRecord(rawPlace({ priceRange: [1, 2] }));
    expect(record?.name).toBe("Sushi Ko");
    expect(record?.priceRange).toBeNull();
  });

  it("is carried into the plan place, and is null for records stored without it", () => {
    const withRange = place("sushi", 47.37, 8.54, { priceRange: { minChf: 30, maxChf: 60 } });
    const stored = place("bar", 47.371, 8.541);
    const { plan } = validatePlan(
      {
        title: "Dinner and drinks",
        needs: [],
        timeline: [],
        sections: [
          { heading: "Dinner", subtitle: "", places: [{ placeId: "sushi", why: "Good sushi", highlight: null }] },
          { heading: "Drinks", subtitle: "", places: [{ placeId: "bar", why: "Good drinks", highlight: null }] },
        ],
      },
      {
        allowed: new Map([withRange, stored].map((p) => [p.id, p])),
        pinnedPlaceIds: [],
        plannedJsDay: 5,
        searchId: "s1",
        request: "dinner then drinks",
        location: "Zurich",
      },
    );
    const places = plan.sections.flatMap((s) => s.places);
    expect(places.find((p) => p.id === "sushi")?.priceRange).toEqual({ minChf: 30, maxChf: 60 });
    expect(places.find((p) => p.id === "bar")?.priceRange).toBeNull();
  });
});
