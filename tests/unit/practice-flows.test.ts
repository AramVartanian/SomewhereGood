import { describe, expect, it } from "vitest";
import { isOpen, offeredDates, slotsFor } from "@/lib/booking/practice/availability";
import { EMPTY_BOOKING, awkwardStep, bookingErrors, dateProblem, isBookableDate, partyProblem, type AwkwardBooking } from "@/lib/booking/practice/awkwardForm";
import { readChosenTime, readTable } from "@/lib/booking/practice/slotsFlow";

const TODAY = "2026-12-03";
const SEED = 7;

const openDay = (site: "awkward" | "slots"): string => offeredDates(TODAY).filter((d) => isOpen(site, SEED, d))[3];
const closedDay = (site: "awkward" | "slots"): string => offeredDates(TODAY).find((d) => !isOpen(site, SEED, d)) ?? "";

describe("awkward form checks", () => {
  const date = openDay("awkward");
  const slots = slotsFor("awkward", SEED, date, 2);
  const free = slots.find((s) => s.available)?.time ?? "";
  const taken = slots.find((s) => !s.available)?.time ?? "";
  const complete: AwkwardBooking = { date, partySize: 2, isTooLarge: false, time: free, isTermsAccepted: true };

  it("accepts a complete booking", () => {
    expect(bookingErrors(SEED, TODAY, complete)).toEqual({});
    expect(awkwardStep(SEED, TODAY, complete)).toBe("details");
  });

  it("asks for everything on an empty form", () => {
    expect(bookingErrors(SEED, TODAY, EMPTY_BOOKING)).toEqual({
      date: "Choose a date.",
      party: "Choose a party size.",
      time: "Choose a time.",
      terms: "Please accept the booking terms.",
    });
  });

  it("explains a closed day and a day outside the window", () => {
    const closed = closedDay("awkward");
    expect(dateProblem(SEED, TODAY, closed)).toMatch(/^We are closed on /);
    expect(dateProblem(SEED, TODAY, "2027-06-01")).toBe("Choose a date from Fri 4 Dec 2026 to Mon 1 Feb 2027.");
    expect(dateProblem(SEED, TODAY, "")).toBeUndefined();
    expect(isBookableDate(SEED, TODAY, closed)).toBe(false);
    expect(isBookableDate(SEED, TODAY, "")).toBe(false);
    expect(isBookableDate(SEED, TODAY, date)).toBe(true);
    expect(bookingErrors(SEED, TODAY, { ...complete, date: closed }).time).toBe("Choose a time.");
  });

  it("sends large groups to the telephone", () => {
    const large = { ...complete, partySize: null, isTooLarge: true };
    expect(partyProblem(large)).toMatch(/telephone/);
    expect(bookingErrors(SEED, TODAY, large).party).toMatch(/telephone/);
  });

  it("refuses a sold-out time and missing terms", () => {
    expect(bookingErrors(SEED, TODAY, { ...complete, time: taken }).time).toMatch(/sold out/);
    expect(bookingErrors(SEED, TODAY, { ...complete, isTermsAccepted: false })).toEqual({ terms: "Please accept the booking terms." });
  });

  it("names the first missing choice as the step", () => {
    expect(awkwardStep(SEED, TODAY, EMPTY_BOOKING)).toBe("party");
    expect(awkwardStep(SEED, TODAY, { ...EMPTY_BOOKING, partySize: 2 })).toBe("date");
    expect(awkwardStep(SEED, TODAY, { ...EMPTY_BOOKING, partySize: 2, date: closedDay("awkward") })).toBe("date");
    expect(awkwardStep(SEED, TODAY, { ...EMPTY_BOOKING, partySize: 2, date })).toBe("time");
  });
});

describe("slots site query string", () => {
  const date = openDay("slots");

  it("reads a party and an open, offered date", () => {
    const table = readTable({ party: "2", date }, SEED, TODAY);
    expect(table?.partySize).toBe(2);
    expect(table?.date).toBe(date);
    expect(table?.slots).toEqual(slotsFor("slots", SEED, date, 2));
  });

  it("refuses a missing party, a closed day and a date outside the window", () => {
    expect(readTable({ date }, SEED, TODAY)).toBeNull();
    expect(readTable({ party: "2" }, SEED, TODAY)).toBeNull();
    expect(readTable({ party: "2", date: closedDay("slots") }, SEED, TODAY)).toBeNull();
    expect(readTable({ party: "2", date: "2025-01-01" }, SEED, TODAY)).toBeNull();
  });

  it("accepts only a free time", () => {
    const table = readTable({ party: "2", date }, SEED, TODAY);
    if (!table) throw new Error("expected a table");
    const free = table.slots.find((s) => s.available)?.time ?? "";
    const taken = table.slots.find((s) => !s.available)?.time ?? "";
    expect(readChosenTime({ time: free }, table)).toBe(free);
    expect(readChosenTime({ time: taken }, table)).toBeNull();
    expect(readChosenTime({}, table)).toBeNull();
  });
});
