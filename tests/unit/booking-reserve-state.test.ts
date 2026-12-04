import { describe, expect, test } from "vitest";
import { reserveStateFrom, safeBookingUrl, safeContactHref, safeLink, type ReserveState } from "@/lib/booking/reserveState";
import type { BookingLink } from "@/lib/booking/types";

const link = (over: Partial<BookingLink> = {}): BookingLink => ({ provider: "aleno", label: "aleno", url: "https://mytools.aleno.me/x?k=1", contactHref: null, prefilled: ["date", "partySize"], ...over });
const found = (l: BookingLink): ReserveState => ({ phase: "found", link: l });
const UNAVAILABLE: ReserveState = { phase: "failed", reason: "unavailable" };

describe("safeBookingUrl", () => {
  test("keeps an https address", () => {
    expect(safeBookingUrl("https://example.ch/book")).toBe("https://example.ch/book");
  });

  test.each(["http://example.ch/book", "javascript:alert(1)", "data:text/html,x", "/book", "", null, 7])("refuses %s", (raw) => {
    expect(safeBookingUrl(raw)).toBeNull();
  });
});

describe("safeContactHref", () => {
  test("keeps phone and email targets", () => {
    expect(safeContactHref("tel:+41440000000")).toBe("tel:+41440000000");
    expect(safeContactHref("MAILTO:info@example.ch")).toBe("MAILTO:info@example.ch");
  });

  test.each(["javascript:alert(1)", "https://example.ch", "tel:", "sms:+41", "", null, {}])("refuses %s", (raw) => {
    expect(safeContactHref(raw)).toBeNull();
  });
});

describe("safeLink", () => {
  test("passes a link whose addresses are safe", () => {
    expect(safeLink(link())).toEqual(link());
    expect(safeLink(link({ provider: "contact", label: "phone or email", url: null, contactHref: "tel:+41440000000", prefilled: [] }))).toMatchObject({ contactHref: "tel:+41440000000" });
  });

  test("passes a link with no address at all, for the no-booking text", () => {
    expect(safeLink(link({ provider: "none", url: null, prefilled: [] }))).toMatchObject({ provider: "none", url: null, contactHref: null });
  });

  test("refuses a link with an address that is not https, tel or mailto", () => {
    expect(safeLink(link({ url: "javascript:alert(1)" }))).toBeNull();
    expect(safeLink(link({ url: "http://example.ch" }))).toBeNull();
    expect(safeLink(link({ url: null, contactHref: "javascript:alert(1)" }))).toBeNull();
  });

  test("refuses anything that is not a link and drops unknown prefilled entries", () => {
    expect(safeLink(null)).toBeNull();
    expect(safeLink("https://example.ch")).toBeNull();
    expect(safeLink({ ...link(), provider: "resy" })).toBeNull();
    expect(safeLink({ ...link(), label: 3 })).toBeNull();
    expect(safeLink({ ...link(), prefilled: ["date", "name"] })?.prefilled).toEqual(["date"]);
    expect(safeLink({ ...link(), prefilled: "date" })?.prefilled).toEqual([]);
  });
});

describe("reserveStateFrom", () => {
  test("shows the link of an ok answer", () => {
    expect(reserveStateFrom({ status: "ok", link: link() })).toEqual(found(link()));
  });

  test("keeps the reason of an expired or rate limited answer", () => {
    expect(reserveStateFrom({ status: "expired", link: null })).toEqual({ phase: "failed", reason: "expired" });
    expect(reserveStateFrom({ status: "rate_limited", link: null })).toEqual({ phase: "failed", reason: "rate_limited" });
  });

  test("reads everything else as could not check", () => {
    expect(reserveStateFrom({ status: "unavailable", link: null })).toEqual(UNAVAILABLE);
    expect(reserveStateFrom({ status: "ok", link: null })).toEqual(UNAVAILABLE);
    expect(reserveStateFrom({ status: "ok", link: link({ url: "javascript:alert(1)" }) })).toEqual(UNAVAILABLE);
    expect(reserveStateFrom(null)).toEqual(UNAVAILABLE);
    expect(reserveStateFrom("ok")).toEqual(UNAVAILABLE);
  });
});

