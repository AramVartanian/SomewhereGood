import { describe, expect, test } from "vitest";
import { formatWishDate, isBookable, nextDateFor, panelText, providerLine, wishFor } from "@/lib/booking/wish";
import type { BookingLink } from "@/lib/booking/types";

// Thursday 3 December 2026, mid afternoon in Zurich.
const NOW = new Date("2026-12-03T14:00:00+01:00");

describe("isBookable", () => {
  test("offers Reserve for restaurants and bars that have a website", () => {
    expect(isBookable({ category: "Swiss restaurant", websiteUri: "https://example.ch" })).toBe(true);
    expect(isBookable({ category: "Cocktail bar", websiteUri: "https://example.ch" })).toBe(true);
    expect(isBookable({ category: "Café", websiteUri: "https://example.ch" })).toBe(true);
  });

  test("does not offer Reserve for museums, parks or places without a website", () => {
    expect(isBookable({ category: "Art museum", websiteUri: "https://example.ch" })).toBe(false);
    expect(isBookable({ category: "Park", websiteUri: "https://example.ch" })).toBe(false);
    expect(isBookable({ category: "Restaurant", websiteUri: null })).toBe(false);
    expect(isBookable({ category: null, websiteUri: "https://example.ch" })).toBe(false);
  });
});

describe("isBookable by category", () => {
  const withSite = (category: string) => isBookable({ category, websiteUri: "https://example.ch" });

  test.each(["Wine bar", "Weinbar", "Kaffeehaus", "Brauerei", "Brewery", "Gastropub", "Bar & Grill", "Café", "Cafe", "Coffee shop", "Italian restaurant", "Bars"])("offers Reserve for %s", (category) => {
    expect(withSite(category)).toBe(true);
  });

  test.each(["Wine shop", "Kitchen supply store", "Barber shop", "Bar stool store", "Bakery", "Museum", "Restaurant supply store", "Beer store", "Cooking school"])("does not offer Reserve for %s", (category) => {
    expect(withSite(category)).toBe(false);
  });
});

describe("nextDateFor", () => {
  test("returns today when the plan is for today's weekday", () => {
    expect(nextDateFor("Thursday", NOW)).toBe("2026-12-03");
  });

  test("returns the coming occurrence of a later weekday", () => {
    expect(nextDateFor("Saturday", NOW)).toBe("2026-12-05");
    expect(nextDateFor("wednesday", NOW)).toBe("2026-12-09");
  });

  test("falls back to today when the day is not a weekday name", () => {
    expect(nextDateFor("Today", NOW)).toBe("2026-12-03");
    expect(nextDateFor("", NOW)).toBe("2026-12-03");
  });

  test("uses the Zurich calendar day, not UTC", () => {
    // 00:30 on Friday in Zurich is still Thursday in UTC.
    expect(nextDateFor("Friday", new Date("2026-12-04T00:30:00+01:00"))).toBe("2026-12-04");
  });
});

describe("wishFor", () => {
  test("takes the date from the plan day, the time from the stop and the size from the settings", () => {
    const wish = wishFor({ plannedTime: "19:30" }, "Saturday", 4, NOW);

    expect(wish).toEqual({ date: "2026-12-05", time: "19:30", partySize: 4 });
  });

  test("has no party size and no time when the plan knows neither", () => {
    expect(wishFor({ plannedTime: null }, "Saturday", null, NOW)).toEqual({ date: "2026-12-05", time: null, partySize: null });
  });

  test("ignores a planned time that is not a clock time", () => {
    expect(wishFor({ plannedTime: "evening" }, "Saturday", 2, NOW).time).toBeNull();
  });

  test("keeps the party size inside what a booking page accepts", () => {
    expect(wishFor({ plannedTime: null }, "Saturday", 40, NOW).partySize).toBe(20);
  });

  test.each([0, -3, 2.5, Number.NaN])("does not guess a party size when the settings hold %s", (size) => {
    expect(wishFor({ plannedTime: null }, "Saturday", size, NOW).partySize).toBeNull();
  });
});

describe("formatWishDate", () => {
  test("reads like a date on a ticket", () => {
    expect(formatWishDate("2026-12-05")).toBe("Saturday 5 Dec");
  });
});

describe("panelText", () => {
  const wish = { date: "2026-12-05", time: "19:30", partySize: 4 };
  const link = (over: Partial<BookingLink>): BookingLink => ({ provider: "aleno", label: "aleno", url: "https://x", contactHref: null, prefilled: ["date", "partySize"], ...over });

  test("says what the link already sets when date and party are prefilled", () => {
    expect(panelText(link({}), wish)).toBe("Books through aleno. This opens the restaurant's own booking page for Saturday 5 Dec, 4 people. You choose the time and confirm there.");
  });

  test("says the party size is still to choose when only the date is prefilled", () => {
    expect(panelText(link({ provider: "foratable", label: "foratable", prefilled: ["date"] }), wish)).toBe(
      "Books through foratable. This opens the restaurant's own booking page for Saturday 5 Dec. You choose the party size and time and confirm there.",
    );
  });

  test("names no party size when none was sent with the link", () => {
    const text = panelText(link({ prefilled: ["date"] }), { ...wish, partySize: null });

    expect(text).toBe("Books through aleno. This opens the restaurant's own booking page for Saturday 5 Dec. You choose the party size and time and confirm there.");
    expect(text).not.toMatch(/\d+ (?:person|people)/);
  });

  test("never prints a party size the wish does not hold, whatever the link claims", () => {
    const text = panelText(link({}), { ...wish, partySize: null });

    expect(text).toBe("Books through aleno. This opens the restaurant's own booking page for Saturday 5 Dec. You choose the party size and time and confirm there.");
  });

  test("promises nothing prefilled for other systems", () => {
    expect(panelText(link({ provider: "thefork", label: "TheFork", prefilled: [] }), wish)).toBe("Books through TheFork. This opens their booking page. You fill in the details there.");
  });

  test("points to phone or email when there is no online booking", () => {
    expect(panelText(link({ provider: "contact", label: "phone or email", url: null, contactHref: "tel:+41440000000", prefilled: [] }), wish)).toBe(
      "No online booking on their website. They take bookings by phone or email.",
    );
  });

  test("is plain when nothing was found", () => {
    expect(panelText(link({ provider: "none", label: "no online booking", url: null, prefilled: [] }), wish)).toBe("No online booking found on their website.");
  });

  test("uses the singular for one person", () => {
    expect(panelText(link({}), { ...wish, partySize: 1 })).toContain("1 person.");
  });
});

describe("providerLine", () => {
  const wish = { date: "2026-12-05", time: "19:30", partySize: 4 };
  const link = (over: Partial<BookingLink>): BookingLink => ({ provider: "aleno", label: "aleno", url: "https://x", contactHref: null, prefilled: ["date", "partySize"], ...over });

  test("names the system and what the link sets, in one short line", () => {
    expect(providerLine(link({}), wish)).toBe("Through aleno, for Saturday 5 Dec, 4 people");
    expect(providerLine(link({ prefilled: ["date"] }), wish)).toBe("Through aleno, for Saturday 5 Dec");
    expect(providerLine(link({}), { ...wish, partySize: null })).toBe("Through aleno, for Saturday 5 Dec");
    expect(providerLine(link({ provider: "thefork", label: "TheFork", prefilled: [] }), wish)).toBe("Through TheFork");
  });

  test("says how to reach a place without online booking", () => {
    expect(providerLine(link({ provider: "contact", url: null, contactHref: "tel:+41440000000", prefilled: [] }), wish)).toBe("No online booking, they take bookings by phone");
    expect(providerLine(link({ provider: "contact", url: null, contactHref: "mailto:a@b.example", prefilled: [] }), wish)).toBe("No online booking, they take bookings by email");
    expect(providerLine(link({ provider: "none", url: null, prefilled: [] }), wish)).toBe("No online booking found on their website");
  });
});
