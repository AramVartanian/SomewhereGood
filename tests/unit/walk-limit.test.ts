import { describe, expect, it } from "vitest";
import { storedWalkLimit, walkLimitFromText, walkLimitInForce, VAGUE_WALK_MINUTES } from "@/lib/agent/walk-limit";

describe("walkLimitFromText", () => {
  it.each([
    ["coffee and cake then a nice view, max 5 min walking between", 5],
    ["walk at most 8 minutes please", 8],
    ["not more than 15 minutes between places", 15],
    ["no more than ten minute walks", 10],
    ["max 12-minute walk", 12],
  ])("reads a stated number of walking minutes from %j", (text, minutes) => {
    expect(walkLimitFromText(text)).toEqual({ kind: "minutes", minutes });
  });

  it.each([
    ["10 minutes between stops", 10],
    ["max 8 minutes between the places", 8],
    ["höchstens 10 Minuten zu Fuss", 10],
    ["nicht mehr als 15 min laufen", 15],
    ["maximal 5 Minuten zu Fuß", 5],
    ["15 minutes on foot at most", 15],
  ])("reads %j as a walking limit", (text, minutes) => {
    expect(walkLimitFromText(text)).toEqual({ kind: "minutes", minutes });
  });

  it("takes the smallest of several stated limits", () => {
    expect(walkLimitFromText("max 10 min walk, ideally 6 minutes walking")).toEqual({ kind: "minutes", minutes: 6 });
  });

  it.each(["dinner at 19:30 for 4", "within 20 minutes by tram", "lunch now near HB, 30 minutes for lunch", "a short walk along the lake after dinner", "we have 45 minutes between the museum and dinner", "20 minutes between lunch and the boat"])(
    "finds no walking limit in %j",
    (text) => {
      expect(walkLimitFromText(text)).toBeNull();
    },
  );

  it.each(["less walking please", "we have a stroller so short distances", "my grandma walks slowly", "closer together", "not too much walking"])(
    "reads %j as a vague request for short walks",
    (text) => {
      expect(walkLimitFromText(text)).toEqual({ kind: "vague" });
    },
  );

  it.each(["walking is fine now", "we don't mind walking", "happy to walk", "we can walk more"])("reads %j as withdrawing a walking limit", (text) => {
    expect(walkLimitFromText(text)).toEqual({ kind: "withdrawn" });
  });

  it("lets a stated number win over a vague phrase", () => {
    expect(walkLimitFromText("less walking, max 7 min walk")).toEqual({ kind: "minutes", minutes: 7 });
  });
});

describe("walkLimitInForce", () => {
  const five = { kind: "minutes", minutes: 5 } as const;

  it("keeps the earlier limit when the new message says nothing about walking", () => {
    expect(walkLimitInForce(five, null)).toEqual(five);
  });

  it("lets the new message replace or withdraw the earlier limit", () => {
    expect(walkLimitInForce(five, { kind: "minutes", minutes: 10 })).toEqual({ kind: "minutes", minutes: 10 });
    expect(walkLimitInForce(five, { kind: "withdrawn" })).toBeNull();
  });

  it("never returns a withdrawal as a limit", () => {
    expect(walkLimitInForce({ kind: "withdrawn" }, null)).toBeNull();
    expect(walkLimitInForce(null, null)).toBeNull();
  });
});

describe("storedWalkLimit", () => {
  it("uses the limit stored with the search, also when it is none", () => {
    expect(storedWalkLimit({ request: "max 5 min walk", walkLimit: null })).toBeNull();
    expect(storedWalkLimit({ request: "anything", walkLimit: { kind: "vague" } })).toEqual({ kind: "vague" });
  });

  it("reads the stored request of an older search that has no stored limit", () => {
    expect(storedWalkLimit({ request: "max 5 min walk" })).toEqual({ kind: "minutes", minutes: 5 });
  });

  it("exports the threshold used for vague requests", () => {
    expect(VAGUE_WALK_MINUTES).toBe(15);
  });
});
