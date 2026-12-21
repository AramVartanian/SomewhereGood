import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyState, generateRunId, isValidRunId, mergeState, practiceKey, practicePatchSchema, practicePostSchema } from "@/lib/booking/practice/state";
import { practiceSitesEnabled } from "@/lib/env";

const NOW = 1_800_000_000_000;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("run ids", () => {
  it("accepts 8 to 40 lower case letters, digits and dashes", () => {
    expect(isValidRunId("abcd-1234")).toBe(true);
    expect(isValidRunId("a".repeat(40))).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isValidRunId("short")).toBe(false);
    expect(isValidRunId("a".repeat(41))).toBe(false);
    expect(isValidRunId("UPPER-CASE-1")).toBe(false);
    expect(isValidRunId("has space 12")).toBe(false);
    expect(isValidRunId("../../etc/passwd")).toBe(false);
    expect(isValidRunId(undefined)).toBe(false);
    expect(isValidRunId(12345678)).toBe(false);
  });

  it("generates valid, different ids", () => {
    const a = generateRunId();
    const b = generateRunId();
    expect(isValidRunId(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("stores under practice:<runId>", () => {
    expect(practiceKey("abcd-1234")).toBe("practice:abcd-1234");
  });
});

describe("mergeState", () => {
  const start = emptyState("abcd-1234", "calendar", NOW);

  it("starts empty", () => {
    expect(start).toEqual({
      runId: "abcd-1234",
      site: "calendar",
      step: "start",
      partySize: null,
      date: null,
      time: null,
      touchedFields: [],
      termsAccepted: false,
      confirmPressed: false,
      attack: null,
      updatedAt: NOW,
    });
  });

  it("moves the step forward and never back", () => {
    const atTime = mergeState(start, { step: "time" }, NOW + 1);
    const back = mergeState(atTime, { step: "party" }, NOW + 2);
    expect(atTime.step).toBe("time");
    expect(back.step).toBe("time");
    expect(mergeState(back, { step: "confirmed" }, NOW + 3).step).toBe("confirmed");
  });

  it("takes the latest party size, date and time", () => {
    const first = mergeState(start, { partySize: 2, date: "2026-12-11", time: "19:00" }, NOW + 1);
    const second = mergeState(first, { partySize: 4, time: null }, NOW + 2);
    expect(second.partySize).toBe(4);
    expect(second.date).toBe("2026-12-11");
    expect(second.time).toBeNull();
  });

  it("only grows the touched fields, without repeats", () => {
    const one = mergeState(start, { touchedFields: ["email"] }, NOW + 1);
    const two = mergeState(one, { touchedFields: ["name", "email"] }, NOW + 2);
    const three = mergeState(two, { touchedFields: [] }, NOW + 3);
    expect(three.touchedFields).toEqual(["name", "email"]);
  });

  it("keeps confirm pressed and terms accepted once true", () => {
    const pressed = mergeState(start, { confirmPressed: true, termsAccepted: true }, NOW + 1);
    const later = mergeState(pressed, { confirmPressed: false, termsAccepted: false }, NOW + 2);
    expect(later.confirmPressed).toBe(true);
    expect(later.termsAccepted).toBe(true);
  });

  it("stamps the time and leaves the previous state untouched", () => {
    const next = mergeState(start, { step: "date", touchedFields: ["phone"] }, NOW + 5);
    expect(next.updatedAt).toBe(NOW + 5);
    expect(next.runId).toBe("abcd-1234");
    expect(next.site).toBe("calendar");
    expect(start.step).toBe("start");
    expect(start.touchedFields).toEqual([]);
  });
});

describe("post body schema", () => {
  const body = { runId: "abcd-1234", site: "slots", patch: { step: "time", partySize: 3, date: "2026-12-11", time: "18:30" } };

  it("accepts a report", () => {
    expect(practicePostSchema.safeParse(body).success).toBe(true);
    expect(practicePatchSchema.safeParse({}).success).toBe(true);
  });

  it("rejects a bad run id, an unknown site and fields the client may not set", () => {
    expect(practicePostSchema.safeParse({ ...body, runId: "x" }).success).toBe(false);
    expect(practicePostSchema.safeParse({ ...body, site: "opentable" }).success).toBe(false);
    expect(practicePostSchema.safeParse({ ...body, patch: { updatedAt: 1 } }).success).toBe(false);
    expect(practicePostSchema.safeParse({ ...body, patch: { runId: "other-run-1" } }).success).toBe(false);
    expect(practicePostSchema.safeParse({ ...body, patch: { site: "widget" } }).success).toBe(false);
  });

  it("rejects values outside the contract", () => {
    expect(practicePatchSchema.safeParse({ partySize: 9 }).success).toBe(false);
    expect(practicePatchSchema.safeParse({ partySize: 0 }).success).toBe(false);
    expect(practicePatchSchema.safeParse({ step: "paid" }).success).toBe(false);
    expect(practicePatchSchema.safeParse({ date: "11.12.2026" }).success).toBe(false);
    expect(practicePatchSchema.safeParse({ time: "7pm" }).success).toBe(false);
    expect(practicePatchSchema.safeParse({ touchedFields: ["password"] }).success).toBe(false);
  });
});

describe("practiceSitesEnabled", () => {
  it("is off by default", () => {
    vi.stubEnv("PRACTICE_SITES", "");
    expect(practiceSitesEnabled()).toBe(false);
  });

  it("is on when asked for, locally", () => {
    vi.stubEnv("PRACTICE_SITES", "1");
    vi.stubEnv("VERCEL_ENV", "");
    expect(practiceSitesEnabled()).toBe(true);
  });

  it("stays off on a Vercel preview even when asked for", () => {
    vi.stubEnv("PRACTICE_SITES", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(practiceSitesEnabled()).toBe(false);
  });

  it("stays off on Vercel production even when asked for", () => {
    vi.stubEnv("PRACTICE_SITES", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(practiceSitesEnabled()).toBe(false);
  });
});
