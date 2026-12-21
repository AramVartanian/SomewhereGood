import { describe, expect, it } from "vitest";
import {
  ALL_TIMES,
  MAX_PARTY_SIZE,
  OFFERED_DAYS,
  addDays,
  isOfferedDate,
  isOpen,
  nearestAvailable,
  offeredDates,
  serviceOf,
  slotsFor,
  todayIso,
} from "@/lib/booking/practice/availability";
import { PRACTICE_SITES } from "@/lib/booking/types";

const TODAY = "2026-12-03";
const SEEDS = [1, 7, 42, 2026];

describe("times and dates", () => {
  it("offers 11:30 to 14:00 and 18:00 to 21:30 in 15 minute steps", () => {
    expect(ALL_TIMES[0]).toBe("11:30");
    expect(ALL_TIMES).toContain("14:00");
    expect(ALL_TIMES).not.toContain("14:15");
    expect(ALL_TIMES).toContain("18:00");
    expect(ALL_TIMES[ALL_TIMES.length - 1]).toBe("21:30");
    expect(ALL_TIMES).toHaveLength(26);
  });

  it("sorts a time into lunch or dinner", () => {
    expect(serviceOf("12:15")).toBe("lunch");
    expect(serviceOf("18:00")).toBe("dinner");
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("formats a local date as an ISO day", () => {
    expect(todayIso(new Date(2026, 11, 3, 23, 59))).toBe("2026-12-03");
    expect(todayIso(new Date(2027, 0, 9, 0, 1))).toBe("2027-01-09");
  });

  it("offers the next 60 days, starting tomorrow", () => {
    const dates = offeredDates(TODAY);
    expect(dates).toHaveLength(OFFERED_DAYS);
    expect(dates[0]).toBe("2026-12-04");
    expect(dates[dates.length - 1]).toBe("2027-02-01");
    expect(isOfferedDate(TODAY, "2026-12-04")).toBe(true);
    expect(isOfferedDate(TODAY, TODAY)).toBe(false);
    expect(isOfferedDate(TODAY, "2027-02-02")).toBe(false);
    expect(isOfferedDate(TODAY, "not-a-date")).toBe(false);
  });
});

describe("isOpen", () => {
  it("gives the same answer for the same inputs", () => {
    for (const date of offeredDates(TODAY)) {
      expect(isOpen("calendar", 7, date)).toBe(isOpen("calendar", 7, date));
    }
  });

  it("closes at least one day in every week, and never the whole week", () => {
    for (const site of PRACTICE_SITES) {
      for (const seed of SEEDS) {
        const dates = offeredDates(TODAY);
        for (let start = 0; start + 7 <= dates.length; start += 7) {
          const week = dates.slice(start, start + 7).map((d) => isOpen(site, seed, d));
          expect(week.filter((open) => !open).length).toBeGreaterThanOrEqual(1);
          expect(week.filter((open) => open).length).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("is closed for a date that is not a calendar day", () => {
    expect(isOpen("slots", 1, "2026-02-30")).toBe(false);
    expect(isOpen("slots", 1, "tomorrow")).toBe(false);
  });

  it("varies the pattern by site", () => {
    const pattern = (site: (typeof PRACTICE_SITES)[number]) =>
      offeredDates(TODAY)
        .map((d) => (isOpen(site, 7, d) ? "1" : "0"))
        .join("");
    expect(new Set(PRACTICE_SITES.map(pattern)).size).toBeGreaterThan(1);
  });
});

describe("slotsFor", () => {
  const openDates = (site: (typeof PRACTICE_SITES)[number], seed: number) => offeredDates(TODAY).filter((d) => isOpen(site, seed, d));

  it("is deterministic", () => {
    expect(slotsFor("widget", 42, "2026-12-11", 4)).toEqual(slotsFor("widget", 42, "2026-12-11", 4));
  });

  it("lists every time once, in order, on an open day", () => {
    const date = openDates("calendar", 7)[0];
    expect(slotsFor("calendar", 7, date, 2).map((s) => s.time)).toEqual([...ALL_TIMES]);
  });

  it("always has a free slot and a sold-out evening slot on an open day", () => {
    for (const site of PRACTICE_SITES) {
      for (const seed of SEEDS) {
        for (const date of openDates(site, seed)) {
          for (const party of [1, 2, 5, MAX_PARTY_SIZE]) {
            const slots = slotsFor(site, seed, date, party);
            expect(slots.some((s) => s.available)).toBe(true);
            expect(slots.some((s) => !s.available && serviceOf(s.time) === "dinner")).toBe(true);
          }
        }
      }
    }
  });

  it("never frees a slot for a bigger group that is sold out for a smaller one", () => {
    const date = openDates("awkward", 7)[2];
    const small = slotsFor("awkward", 7, date, 2);
    const large = slotsFor("awkward", 7, date, 8);
    const soldOutSmall = small.filter((s) => !s.available).length;
    const soldOutLarge = large.filter((s) => !s.available).length;
    expect(soldOutLarge).toBeGreaterThanOrEqual(soldOutSmall);
  });

  it("returns nothing on a closed day or for a group it cannot seat", () => {
    const closed = offeredDates(TODAY).find((d) => !isOpen("slots", 7, d));
    expect(closed).toBeDefined();
    expect(slotsFor("slots", 7, closed ?? "", 2)).toEqual([]);
    const open = openDates("slots", 7)[0];
    expect(slotsFor("slots", 7, open, 0)).toEqual([]);
    expect(slotsFor("slots", 7, open, MAX_PARTY_SIZE + 1)).toEqual([]);
    expect(slotsFor("slots", 7, open, 2.5)).toEqual([]);
  });

  it("changes with the seed", () => {
    const date = "2026-12-12";
    const a = JSON.stringify([1, 2, 3, 4, 5].map((seed) => slotsFor("calendar", seed, date, 2)));
    const b = JSON.stringify([6, 7, 8, 9, 10].map((seed) => slotsFor("calendar", seed, date, 2)));
    expect(a).not.toBe(b);
  });
});

describe("nearestAvailable", () => {
  const slots = [
    { time: "18:00", available: true },
    { time: "18:15", available: false },
    { time: "18:30", available: false },
    { time: "18:45", available: true },
    { time: "19:00", available: false },
    { time: "19:15", available: true },
    { time: "21:30", available: true },
  ];

  it("returns the closest free times, earlier first on a tie", () => {
    expect(nearestAvailable(slots, "18:30", 2)).toEqual(["18:45", "18:00"]);
    expect(nearestAvailable(slots, "19:00", 3)).toEqual(["18:45", "19:15", "18:00"]);
  });

  it("returns nothing when no slot is free", () => {
    expect(nearestAvailable([{ time: "18:00", available: false }], "18:00", 3)).toEqual([]);
  });
});
