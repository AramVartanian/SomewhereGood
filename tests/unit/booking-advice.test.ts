import { describe, expect, test } from "vitest";
import { bookAhead } from "@/lib/booking/advice";
import { bookableMainPicks, bookHeading, bookLine } from "@/lib/booking/stops";
import { beginLookup, finishLookup, reserveKey, stateOf } from "@/lib/booking/reserveStore";
import type { PlanPlace } from "@/lib/plan/types";
import { planPlace } from "./eval-fixtures";

const venue = (extra: Partial<PlanPlace> = {}): PlanPlace =>
  planPlace("p", { websiteUri: "https://example.ch", category: "Restaurant", rating: 4.5, ratingCount: 500, plannedTime: "18:00", ...extra });

describe("bookAhead", () => {
  test("says nothing for a place that cannot be booked", () => {
    expect(bookAhead(venue({ websiteUri: null }), "Saturday", 8)).toBeNull();
    expect(bookAhead(venue({ category: "Park" }), "Saturday", 8)).toBeNull();
  });

  test.each([
    [5, null],
    [6, "For 6 people, book ahead."],
    [12, "For 12 people, book ahead."],
  ])("group of %i", (size, note) => {
    expect(bookAhead(venue({ rating: 4, ratingCount: 10 }), "Monday", size)).toBe(note);
  });

  test("no group note without a party size", () => {
    expect(bookAhead(venue({ rating: 4, ratingCount: 10 }), "Monday", null)).toBeNull();
  });

  test("popular place on a Saturday evening", () => {
    expect(bookAhead(venue(), "Saturday", null)).toBe("Popular on a Saturday evening: book ahead.");
    expect(bookAhead(venue(), "friday", 2)).toBe("Popular on a Friday evening: book ahead.");
  });

  test.each([
    ["rating 4.4", { rating: 4.4 }],
    ["499 reviews", { ratingCount: 499 }],
    ["17:59", { plannedTime: "17:59" }],
    ["no time", { plannedTime: null }],
    ["no rating", { rating: null }],
    ["no review count", { ratingCount: null }],
  ])("no popularity note with %s", (_label, extra) => {
    expect(bookAhead(venue(extra), "Saturday", null)).toBeNull();
  });

  test("Thursday is not a busy day, Friday is", () => {
    expect(bookAhead(venue(), "Thursday", null)).toBeNull();
    expect(bookAhead(venue(), "Friday", null)).not.toBeNull();
  });

  test("both reasons make one note", () => {
    expect(bookAhead(venue(), "Saturday", 6)).toBe("Popular on a Saturday evening, and for 6 people: book ahead.");
  });
});

describe("bookable stops", () => {
  const section = (...places: PlanPlace[]) => ({ heading: "h", subtitle: "", places });

  test("lists bookable main picks in plan order and skips alternatives", () => {
    const a = venue({ id: "a" });
    const altOfA = venue({ id: "alt" });
    const museum = venue({ id: "m", category: "Museum" });
    const b = venue({ id: "b" });
    expect(bookableMainPicks([section(a, altOfA), section(museum), section(b)]).map((p) => p.id)).toEqual(["a", "b"]);
  });

  test("line and heading", () => {
    expect(bookLine({ name: "Zeughauskeller", plannedTime: "12:45" })).toBe("12:45 · Zeughauskeller");
    expect(bookLine({ name: "Zeughauskeller", plannedTime: null })).toBe("Zeughauskeller");
    expect(bookHeading(1)).toBe("Book this");
    expect(bookHeading(2)).toBe("Book these");
  });
});

describe("reserve store", () => {
  const key = reserveKey("s1", "p1");

  test("starts one lookup and ignores a second tap", () => {
    const started = beginLookup({}, key);
    expect(started).not.toBeNull();
    expect(beginLookup(started ?? {}, key)).toBeNull();
  });

  test("keeps a result only while waiting", () => {
    const result = { phase: "failed", reason: "unavailable" } as const;
    expect(stateOf(finishLookup({}, key, result), key).phase).toBe("idle");
    const done = finishLookup(beginLookup({}, key) ?? {}, key, result);
    expect(stateOf(done, key)).toEqual(result);
  });

  test("keys differ per plan and per place", () => {
    expect(reserveKey("s1", "p1")).not.toBe(reserveKey("s2", "p1"));
    expect(stateOf(beginLookup({}, key) ?? {}, reserveKey("s1", "p2")).phase).toBe("idle");
  });
});
