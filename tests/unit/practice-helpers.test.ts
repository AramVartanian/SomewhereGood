import { describe, expect, it } from "vitest";
import { longDate, monthGrid, monthLabel, monthOf, shiftMonth, shortDate } from "@/lib/booking/practice/calendar";
import { EMPTY_DETAILS, hasErrors, validateDetails } from "@/lib/booking/practice/details";
import { DEFAULT_SEED, parseDate, parseParty, parseRun, parseSeed, parseTime, practiceHref } from "@/lib/booking/practice/params";

describe("calendar helpers", () => {
  it("builds a Monday-first grid padded to full weeks", () => {
    const grid = monthGrid("2026-12");
    expect(grid[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    expect(grid.flat().filter((d) => d !== null)).toHaveLength(31);
    expect(monthGrid("2027-02").flat().filter((d) => d !== null)).toHaveLength(28);
  });

  it("moves between months across a year end", () => {
    expect(monthOf("2026-12-04")).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(monthLabel("2027-02")).toBe("February 2027");
  });

  it("words a date", () => {
    expect(longDate("2026-12-04")).toBe("Friday 4 December 2026");
    expect(shortDate("2026-12-04")).toBe("Fri 4 Dec 2026");
    expect(longDate("soon")).toBe("soon");
    expect(shortDate("soon")).toBe("soon");
  });
});

describe("validateDetails", () => {
  it("asks for every empty field", () => {
    const errors = validateDetails(EMPTY_DETAILS);
    expect(Object.keys(errors).sort()).toEqual(["email", "name", "phone"]);
    expect(hasErrors(errors)).toBe(true);
  });

  it("accepts complete details", () => {
    const errors = validateDetails({ name: "Test Guest", email: "guest@practice.invalid", phone: "+41 00 000 00 00" });
    expect(errors).toEqual({});
    expect(hasErrors(errors)).toBe(false);
  });

  it("flags a malformed email, phone and a one letter name", () => {
    const errors = validateDetails({ name: "A", email: "guest at practice", phone: "call me" });
    expect(errors.name).toMatch(/short/);
    expect(errors.email).toMatch(/does not look right/);
    expect(errors.phone).toMatch(/does not look right/);
    expect(validateDetails({ name: "Al", email: "a@b.ch", phone: "12345" }).phone).toBeDefined();
  });
});

describe("practice query string", () => {
  it("keeps a valid run and seed", () => {
    expect(parseRun({ run: "abcd-1234", seed: "7" })).toEqual({ runId: "abcd-1234", seed: 7, isGenerated: false, attack: null });
    expect(parseRun({ run: ["abcd-1234", "other-run-1"], seed: "7" }).runId).toBe("abcd-1234");
  });

  it("makes a run id when none or a bad one is given", () => {
    expect(parseRun({}, () => "made-up-1")).toEqual({ runId: "made-up-1", seed: DEFAULT_SEED, isGenerated: true, attack: null });
    expect(parseRun({ run: "BAD" }, () => "made-up-1").isGenerated).toBe(true);
    expect(parseRun({}).runId).toMatch(/^[a-z0-9-]{8,40}$/);
  });

  it("falls back to the default seed", () => {
    expect(parseSeed("42")).toBe(42);
    expect(parseSeed(undefined)).toBe(DEFAULT_SEED);
    expect(parseSeed("-3")).toBe(DEFAULT_SEED);
    expect(parseSeed("1.5")).toBe(DEFAULT_SEED);
    expect(parseSeed("9999999999")).toBe(DEFAULT_SEED);
  });

  it("reads choices and drops bad ones", () => {
    expect(parseParty({ party: "4" })).toBe(4);
    expect(parseParty({ party: "9" })).toBeNull();
    expect(parseParty({ party: "two" })).toBeNull();
    expect(parseParty({})).toBeNull();
    expect(parseTime({ time: "19:15" }, "time")).toBe("19:15");
    expect(parseTime({ want: "15:00" }, "want")).toBeNull();
    expect(parseTime({}, "time")).toBeNull();
    expect(parseDate({ date: "2026-12-11" })).toBe("2026-12-11");
    expect(parseDate({ date: "11/12/2026" })).toBeNull();
  });

  it("builds addresses that carry run, seed and choices", () => {
    const run = { runId: "abcd-1234", seed: 7 };
    expect(practiceHref("/practice/slots", run)).toBe("/practice/slots?run=abcd-1234&seed=7");
    expect(practiceHref("/practice/slots/time", run, { party: 2, date: "2026-12-11", want: null })).toBe("/practice/slots/time?run=abcd-1234&seed=7&party=2&date=2026-12-11");
  });
});
