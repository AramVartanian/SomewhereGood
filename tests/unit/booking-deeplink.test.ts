import { describe, expect, it } from "vitest";
import { reserveWishSchema, buildBookingLink, PERSONAL_PARAMS } from "@/lib/booking/deeplink";
import { BOOKING_PROVIDERS, PROVIDER_LABELS, type BookingDetection, type BookingProvider, type BookingWish } from "@/lib/booking/types";

const WISH: BookingWish = { date: "2026-12-19", time: "19:30", partySize: 4 };
const ALENO_URL = "https://mytools.aleno.me/reservations/v2.0/reservations.html?k=eyJrIjoiZXhhbXBsZSJ9%2B%3D&locale=de";
/** The restaurant's website as the place record has it; the site itself answers without "www.". */
const WEBSITE = "https://www.restaurant.example/";
const NO_BOOKING = { provider: "none", label: "no online booking", url: null, contactHref: null, prefilled: [] };
const FORATABLE_URL = "https://foratable.com/reserve/restaurant/0123456789abcdef0123456789abcdef/";

function detection(provider: BookingProvider, bookingUrl: string | null, contactHref: string | null = null): BookingDetection {
  return { provider, bookingUrl, contactHref };
}

describe("buildBookingLink", () => {
  it("sets date, group size and the direct flag for aleno, and no time", () => {
    const link = buildBookingLink(detection("aleno", ALENO_URL), WISH);

    expect(link).toEqual({
      provider: "aleno",
      label: "aleno",
      url: "https://mytools.aleno.me/reservations/v2.0/reservations.html?k=eyJrIjoiZXhhbXBsZSJ9%2B%3D&locale=de&date=2026-12-19&paxDef=4&direct",
      contactHref: null,
      prefilled: ["date", "partySize"],
    });
    expect(link.url).not.toContain("19:30");
    expect(link.url).not.toContain("19%3A30");
  });

  it("sets the date and the direct flag but no group size for aleno when the party size is not known", () => {
    const link = buildBookingLink(detection("aleno", ALENO_URL), { ...WISH, partySize: null });

    expect(link.url).toBe("https://mytools.aleno.me/reservations/v2.0/reservations.html?k=eyJrIjoiZXhhbXBsZSJ9%2B%3D&locale=de&date=2026-12-19&direct");
    expect(link.url).not.toContain("paxDef");
    expect(link.prefilled).toEqual(["date"]);
  });

  it("does not carry over a group size found on the detected aleno address", () => {
    const link = buildBookingLink(detection("aleno", `${ALENO_URL}&paxDef=9`), { ...WISH, partySize: null });

    expect(link.url).not.toContain("paxDef");
  });

  it("sets the date for foratable the same way without a party size", () => {
    const link = buildBookingLink(detection("foratable", FORATABLE_URL), { ...WISH, partySize: null });

    expect(link.url).toBe(`${FORATABLE_URL}?date=2026-12-19`);
    expect(link.prefilled).toEqual(["date"]);
  });

  it("drops everything but the key and locale from an aleno address", () => {
    const link = buildBookingLink(detection("aleno", `${ALENO_URL}&date=2020-01-01&paxDef=9&utm_source=x`), WISH);

    expect(link.url).toBe("https://mytools.aleno.me/reservations/v2.0/reservations.html?k=eyJrIjoiZXhhbXBsZSJ9%2B%3D&locale=de&date=2026-12-19&paxDef=4&direct");
  });

  it("sets only the date for foratable and keeps its other parameters", () => {
    const link = buildBookingLink(detection("foratable", `${FORATABLE_URL}?lang=de&date=2020-01-01`), WISH);

    expect(link.url).toBe(`${FORATABLE_URL}?lang=de&date=2026-12-19`);
    expect(link.prefilled).toEqual(["date"]);
    expect(link.url).not.toContain("pax");
  });

  it.each([
    ["guestplan", "https://zum-beispiel.guestplan.io/"],
    ["thefork", "https://widget.thefork.com/123456-abc"],
    ["opentable", "https://www.opentable.com/restref/client/?rid=4321"],
  ] as const)("returns the plain page for %s", (provider, bookingUrl) => {
    const link = buildBookingLink(detection(provider, bookingUrl), WISH);

    expect(link).toEqual({ provider, label: PROVIDER_LABELS[provider], url: bookingUrl, contactHref: null, prefilled: [] });
  });

  it("does not prefill when the address is the restaurant's own page", () => {
    const aleno = buildBookingLink(detection("aleno", "https://restaurant.example/reservieren"), WISH, WEBSITE);
    const foratable = buildBookingLink(detection("foratable", "https://restaurant.example/"), WISH, WEBSITE);

    expect(aleno).toMatchObject({ url: "https://restaurant.example/reservieren", prefilled: [] });
    expect(foratable).toMatchObject({ url: "https://restaurant.example/", prefilled: [] });
  });

  it("passes contact details through and never a page address with them", () => {
    const link = buildBookingLink(detection("contact", "https://restaurant.example/", "tel:+41440000000"), WISH);

    expect(link).toEqual({ provider: "contact", label: "phone or email", url: null, contactHref: "tel:+41440000000", prefilled: [] });
  });

  it("has no address when nothing was found", () => {
    const link = buildBookingLink(detection("none", null, "tel:+41440000000"), WISH);

    expect(link).toEqual({ provider: "none", label: "no online booking", url: null, contactHref: null, prefilled: [] });
  });

  it.each(["http://foratable.com/reserve/restaurant/abc", "javascript:alert(1)", "not a url", "https://u:p@foratable.com/x", null])(
    "has no address when the detected one is %s",
    (bookingUrl) => {
      expect(buildBookingLink(detection("foratable", bookingUrl), WISH).url).toBeNull();
    },
  );

  it.each([
    { date: "19.12.2026", time: null, partySize: 2 },
    { date: "2026-02-31", time: null, partySize: 2 },
    { date: "2026-12-19", time: null, partySize: 0 },
    { date: "2026-12-19", time: null, partySize: 21 },
    { date: "2026-12-19", time: null, partySize: 2.5 },
    { date: "2026-12-19&email=x", time: null, partySize: 2 },
    { date: "2026-12-19", time: "25:00", partySize: 2 },
  ])("returns the plain page without prefill for the invalid wish %o", (wish) => {
    const link = buildBookingLink(detection("aleno", ALENO_URL), wish);

    expect(link.url).toBe(ALENO_URL);
    expect(link.prefilled).toEqual([]);
  });

  it.each([
    ["aleno", "https://mytools.aleno.me.evil.example/reservations/v2.0/reservations.html?k=abcd1234"],
    ["foratable", "https://evil.example/reserve/restaurant/0123456789abcdef"],
    ["guestplan", "https://www.guestplan.io/"],
    ["guestplan", "https://guestplan.io.evil.example/"],
    ["thefork", "https://thefork.evil.example/restaurant/x"],
    ["opentable", "https://opentable.com.evil.example/r/x"],
  ] as const)("turns a stored %s address on a host that is not the system's into no online booking", (provider, bookingUrl) => {
    expect(buildBookingLink(detection(provider, bookingUrl), WISH, WEBSITE)).toEqual(NO_BOOKING);
  });

  it("keeps the restaurant's own page only on the website the detection came from", () => {
    const own = detection("foratable", "https://restaurant.example/reservieren");

    expect(buildBookingLink(own, WISH, WEBSITE).url).toBe("https://restaurant.example/reservieren");
    expect(buildBookingLink(own, WISH, "https://other.example/")).toEqual(NO_BOOKING);
    expect(buildBookingLink(own, WISH, "not a url")).toEqual(NO_BOOKING);
    expect(buildBookingLink(own, WISH)).toEqual(NO_BOOKING);
    expect(buildBookingLink(detection("opentable", "https://restaurant.example/"), WISH, WEBSITE)).toEqual(NO_BOOKING);
  });

  it.each(["javascript:alert(1)", "https://evil.example/", "tel:", "", null])("turns the stored contact target %s into no online booking", (contactHref) => {
    expect(buildBookingLink(detection("contact", null, contactHref), WISH)).toEqual(NO_BOOKING);
  });

  it("keeps a stored email target", () => {
    expect(buildBookingLink(detection("contact", null, "mailto:info@restaurant.example"), WISH).contactHref).toBe("mailto:info@restaurant.example");
  });

  it("uses the visitor-facing label of every provider", () => {
    for (const provider of BOOKING_PROVIDERS) {
      // A contact detection always carries its phone or email target; without one it reads as no online booking.
      expect(buildBookingLink(detection(provider, null, "tel:+41440000000"), WISH).label).toBe(PROVIDER_LABELS[provider]);
    }
  });
});

describe("personal data never reaches a booking link", () => {
  const personalQuery = "firstName=Ada&LASTNAME=Lovelace&name=Ada+L&Email=ada%40example.com&phone=%2B41790000000&comment=window&lastName=x&keep=1";
  const withPersonal: Array<[BookingProvider, string]> = [
    ["aleno", `${ALENO_URL}&${personalQuery}`],
    ["aleno", `https://restaurant.example/reservieren?${personalQuery}`],
    ["foratable", `${FORATABLE_URL}?${personalQuery}#email=ada@example.com`],
    ["guestplan", `https://zum-beispiel.guestplan.io/?${personalQuery}`],
    ["thefork", `https://widget.thefork.com/123456-abc?${personalQuery}`],
    ["opentable", `https://www.opentable.com/restref/client/?rid=4321&${personalQuery}#name=Ada`],
  ];

  it.each(withPersonal)("strips every personal parameter from a detected %s address", (provider, bookingUrl) => {
    const link = buildBookingLink(detection(provider, bookingUrl), WISH, WEBSITE);

    const url = new URL(link.url ?? "");
    const names = [...url.searchParams.keys()].map((name) => name.toLowerCase());
    for (const personal of PERSONAL_PARAMS) {
      expect(names).not.toContain(personal.toLowerCase());
    }
    expect(url.hash).toBe("");
    expect(link.url).not.toMatch(/ada|lovelace|41790000000|window/i);
  });

  it("covers exactly the agreed parameter names", () => {
    expect([...PERSONAL_PARAMS]).toEqual(["firstName", "lastName", "name", "email", "phone", "comment"]);
  });

  it("keeps harmless parameters on plain links", () => {
    const link = buildBookingLink(detection("guestplan", `https://zum-beispiel.guestplan.io/?${personalQuery}`), WISH);

    expect(link.url).toBe("https://zum-beispiel.guestplan.io/?keep=1");
  });
});

describe("reserveWishSchema", () => {
  it("accepts a wish with and without a time", () => {
    expect(reserveWishSchema.safeParse(WISH).success).toBe(true);
    expect(reserveWishSchema.safeParse({ ...WISH, time: null }).success).toBe(true);
  });

  it("accepts a wish without a party size", () => {
    expect(reserveWishSchema.safeParse({ ...WISH, partySize: null }).success).toBe(true);
  });

  it("rejects impossible dates, times and group sizes", () => {
    expect(reserveWishSchema.safeParse({ ...WISH, date: "2026-13-01" }).success).toBe(false);
    expect(reserveWishSchema.safeParse({ ...WISH, time: "7pm" }).success).toBe(false);
    expect(reserveWishSchema.safeParse({ ...WISH, partySize: 21 }).success).toBe(false);
    expect(reserveWishSchema.safeParse({ ...WISH, partySize: 0 }).success).toBe(false);
    expect(reserveWishSchema.safeParse({ date: WISH.date, time: WISH.time }).success).toBe(false);
  });
});
