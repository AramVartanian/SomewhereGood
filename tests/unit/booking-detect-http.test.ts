import { describe, expect, test, vi } from "vitest";
import { detectBooking, secureAddress } from "@/lib/booking/detect";

const ALENO_PAGE = '<a href="https://mytools.aleno.me/reservations/v2.0/reservations.html?k=abc123&locale=de">Reservieren</a>';

describe("secureAddress", () => {
  test("turns an http address into the same https address", () => {
    expect(secureAddress("http://hiltl.ch/?utm_source=gmb")).toBe("https://hiltl.ch/?utm_source=gmb");
  });

  test("leaves https addresses and unreadable input alone", () => {
    expect(secureAddress("https://www.kindli.ch/restaurant")).toBe("https://www.kindli.ch/restaurant");
    expect(secureAddress("not an address")).toBe("not an address");
  });
});

describe("detectBooking with an http website from Google", () => {
  test("reads the site over https and finds the booking system", async () => {
    // Arrange
    const fetchPage = vi.fn(async (url: string) => ({ ok: true as const, url, html: ALENO_PAGE }));
    const store = { get: async () => null, set: async () => undefined };

    // Act
    const detection = await detectBooking({ placeId: "place-1", websiteUri: "http://hiltl.ch/?utm_source=gmb" }, { fetchPage, store, now: () => 0 });

    // Assert
    expect(fetchPage).toHaveBeenCalledWith("https://hiltl.ch/?utm_source=gmb", expect.anything());
    expect(detection?.provider).toBe("aleno");
  });
});
