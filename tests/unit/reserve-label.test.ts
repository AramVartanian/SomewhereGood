import { describe, expect, it } from "vitest";
import { reserveAction, reserveNote } from "@/lib/booking/reserveLabel";
import type { BookingLink } from "@/lib/booking/types";

const link = (over: Partial<BookingLink> = {}): BookingLink => ({ provider: "thefork", label: "TheFork", url: "https://x.example", contactHref: null, prefilled: ["date", "partySize"], ...over });
const found = (over: Partial<BookingLink> = {}) => ({ phase: "found" as const, link: link(over) });
const wish = { date: "2026-12-26", time: "19:30", partySize: 3 };

describe("reserveAction", () => {
  it("names the booking system before the tap", () => {
    expect(reserveAction(found(), null)).toEqual({ kind: "book", label: "Reserve on TheFork", href: "https://x.example" });
  });

  it("calls or emails when that is the only way", () => {
    expect(reserveAction(found({ url: null, contactHref: "tel:+41441234567" }), null)).toMatchObject({ kind: "call", label: "Call +41 44 123 45 67" });
    expect(reserveAction(found({ url: null, contactHref: "mailto:a@b.example" }), null)).toMatchObject({ kind: "email", label: "Email to book" });
  });

  it("offers the website when the lookup failed, and nothing when there is no way to book", () => {
    expect(reserveAction({ phase: "failed", reason: "unavailable" }, "https://r.example")).toMatchObject({ kind: "website", href: "https://r.example" });
    expect(reserveAction(found({ provider: "none", url: null }), "https://r.example")).toBeNull();
    expect(reserveAction({ phase: "checking" }, "https://r.example")).toBeNull();
  });
});

describe("reserveNote", () => {
  it("promises only what the link sets", () => {
    expect(reserveNote(link(), wish)).toBe("Opens set to Saturday 26 Dec, 3 people. You confirm there.");
    expect(reserveNote(link(), { ...wish, partySize: 1 })).toContain("1 person.");
    expect(reserveNote(link(), { ...wish, partySize: null })).toBe("Opens set to Saturday 26 Dec. You confirm there.");
    expect(reserveNote(link({ prefilled: ["date"] }), wish)).toBe("Opens set to Saturday 26 Dec. You confirm there.");
    expect(reserveNote(link({ prefilled: [] }), wish)).toBeNull();
  });
});
