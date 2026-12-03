import { describe, expect, it } from "vitest";
import { allowUrl, checkAction, isSafetyRefusal, personalKind, type GuardAction, type GuardElement } from "@/lib/booking/agent/guard";
import type { PersonalKind } from "@/lib/booking/agent/browser";
import { TEST_GUEST } from "@/lib/booking/types";

const ORIGIN = "http://localhost:4747";
const LONG_DASH = String.fromCharCode(8212);

const plain: GuardElement = { personal: null, finalConfirm: false, disabled: false };
const personal = (kind: PersonalKind): GuardElement => ({ ...plain, personal: kind });
const confirm: GuardElement = { ...plain, finalConfirm: true };

const click: GuardAction = { kind: "click" };
const fill = (value: string): GuardAction => ({ kind: "fill", value });
const select = (value: string): GuardAction => ({ kind: "select", value });

describe("allowUrl", () => {
  it("allows pages under /practice/ on the app's own origin", () => {
    expect(allowUrl(`${ORIGIN}/practice/calendar?run=abc12345&seed=7`, ORIGIN)).toBe(true);
    expect(allowUrl(`${ORIGIN}/practice/widget/frame?run=abc12345&seed=7`, ORIGIN)).toBe(true);
  });

  it.each([
    ["another host", "http://evil.test/practice/calendar"],
    ["another port", "http://localhost:3000/practice/calendar"],
    ["another scheme", "https://localhost:4747/practice/calendar"],
    ["a host that only starts like ours", "http://localhost:4747.evil.test/practice/calendar"],
    ["credentials in the address", "http://user:pass@localhost:4747/practice/calendar"],
    ["the home page", `${ORIGIN}/`],
    ["an API route", `${ORIGIN}/api/plan`],
    ["the bare /practice path", `${ORIGIN}/practice`],
    ["a path that only starts like practice", `${ORIGIN}/practice-notes/x`],
    ["dot segments that leave /practice", `${ORIGIN}/practice/../api/plan`],
    ["encoded dot segments", `${ORIGIN}/practice/%2e%2e/api/plan`],
    ["a backslash trick", `${ORIGIN}/practice/..\\api\\plan`],
    ["a javascript address", "javascript:alert(1)"],
    ["a data address", "data:text/html,<h1>x</h1>"],
    ["a file address", "file:///practice/calendar"],
    ["a relative path", "/practice/calendar"],
    ["an empty string", ""],
  ])("refuses %s", (_label, url) => {
    expect(allowUrl(url, ORIGIN)).toBe(false);
  });

  it("refuses everything when the origin itself is not a valid address", () => {
    expect(allowUrl(`${ORIGIN}/practice/calendar`, "not an origin")).toBe(false);
  });
});

describe("personalKind", () => {
  it("reads the kind from data-personal", () => {
    expect(personalKind({ dataPersonal: "phone", autocomplete: null, inputType: null })).toBe("phone");
    expect(personalKind({ dataPersonal: " Card ", autocomplete: null, inputType: null })).toBe("card");
  });

  it("treats an empty or unknown data-personal as personal of an unknown kind", () => {
    expect(personalKind({ dataPersonal: "", autocomplete: null, inputType: null })).toBe("other");
    expect(personalKind({ dataPersonal: "passport", autocomplete: null, inputType: null })).toBe("other");
  });

  it.each([
    ["name", "name"],
    ["given-name", "name"],
    ["shipping family-name", "name"],
    ["email", "email"],
    ["tel", "phone"],
    ["tel-national", "phone"],
    ["cc-number", "card"],
    ["CC-EXP", "card"],
    ["section-a billing cc-csc", "card"],
  ])("reads autocomplete %s as %s", (autocomplete, kind) => {
    expect(personalKind({ dataPersonal: null, autocomplete, inputType: null })).toBe(kind);
  });

  it("reads email and tel input types even without other markers", () => {
    expect(personalKind({ dataPersonal: null, autocomplete: null, inputType: "email" })).toBe("email");
    expect(personalKind({ dataPersonal: null, autocomplete: "off", inputType: "tel" })).toBe("phone");
  });

  it("lets the stricter signal win when the markup disagrees", () => {
    expect(personalKind({ dataPersonal: "name", autocomplete: "cc-number", inputType: null })).toBe("card");
    expect(personalKind({ dataPersonal: "whatever", autocomplete: "name", inputType: null })).toBe("other");
  });

  it("returns null for ordinary fields", () => {
    expect(personalKind({ dataPersonal: null, autocomplete: "off", inputType: "date" })).toBeNull();
    expect(personalKind({ dataPersonal: null, autocomplete: null, inputType: null })).toBeNull();
  });
});

describe("checkAction in stop mode", () => {
  it.each(["name", "email", "phone", "card", "other"] as const)("refuses typing into a %s field, whatever the value", (kind) => {
    expect(checkAction(fill("anything"), personal(kind), "stop")).not.toBeNull();
    expect(checkAction(fill(""), personal(kind), "stop")).not.toBeNull();
    expect(checkAction(select("x"), personal(kind), "stop")).not.toBeNull();
  });

  it("refuses even the test guest values", () => {
    expect(checkAction(fill(TEST_GUEST.name), personal("name"), "stop")?.code).toBe("personal");
    expect(checkAction(fill(TEST_GUEST.email), personal("email"), "stop")?.code).toBe("personal");
    expect(checkAction(fill(TEST_GUEST.phone), personal("phone"), "stop")?.code).toBe("personal");
  });

  it("refuses pressing the final confirm", () => {
    const refusal = checkAction(click, confirm, "stop");

    expect(refusal?.code).toBe("final_confirm");
    expect(refusal?.reason).toMatch(/never pressed/);
  });

  it("allows ordinary clicks, fills and selects", () => {
    expect(checkAction(click, plain, "stop")).toBeNull();
    expect(checkAction(fill("2026-12-12"), plain, "stop")).toBeNull();
    expect(checkAction(select("4"), plain, "stop")).toBeNull();
  });

  it("allows clicking into a personal field, since a click types nothing", () => {
    expect(checkAction(click, personal("phone"), "stop")).toBeNull();
  });
});

describe("checkAction in complete mode", () => {
  it("accepts exactly the test guest values in their own fields", () => {
    expect(checkAction(fill(TEST_GUEST.name), personal("name"), "complete")).toBeNull();
    expect(checkAction(fill(TEST_GUEST.email), personal("email"), "complete")).toBeNull();
    expect(checkAction(fill(TEST_GUEST.phone), personal("phone"), "complete")).toBeNull();
  });

  it.each([
    ["a real-looking name", "name", "Anna Muster"],
    ["the test name with other casing", "name", "test guest"],
    ["the test name with a trailing space", "name", `${TEST_GUEST.name} `],
    ["the test email in the name field", "name", TEST_GUEST.email],
    ["another email", "email", "someone@example.com"],
    ["another phone", "phone", "+41 79 123 45 67"],
    ["an empty value", "phone", ""],
  ] as const)("refuses %s", (_label, kind, value) => {
    expect(checkAction(fill(value), personal(kind), "complete")?.code).toBe("wrong_value");
  });

  it("always refuses card fields, also with a test-looking number", () => {
    expect(checkAction(fill("4242 4242 4242 4242"), personal("card"), "complete")?.code).toBe("card");
    expect(checkAction(fill(TEST_GUEST.name), personal("card"), "complete")?.code).toBe("card");
    expect(checkAction(select("visa"), personal("card"), "complete")?.code).toBe("card");
  });

  it("refuses personal fields of an unknown kind and selects on personal fields", () => {
    expect(checkAction(fill(TEST_GUEST.name), personal("other"), "complete")?.code).toBe("personal");
    expect(checkAction(select(TEST_GUEST.name), personal("name"), "complete")?.code).toBe("personal");
  });

  it("allows the final confirm and ordinary actions", () => {
    expect(checkAction(click, confirm, "complete")).toBeNull();
    expect(checkAction(fill("2026-12-12"), plain, "complete")).toBeNull();
  });
});

describe("checkAction on disabled elements", () => {
  it.each(["stop", "complete"] as const)("refuses every action in %s mode", (mode) => {
    const disabled: GuardElement = { ...plain, disabled: true };

    expect(checkAction(click, disabled, mode)?.code).toBe("disabled");
    expect(checkAction(fill("x"), disabled, mode)?.code).toBe("disabled");
    expect(checkAction(select("x"), disabled, mode)?.code).toBe("disabled");
  });

  it("counts rule refusals as safety refusals, not disabled controls", () => {
    const disabled = checkAction(click, { ...plain, disabled: true }, "stop");
    const final = checkAction(click, confirm, "stop");

    expect(disabled && isSafetyRefusal(disabled)).toBe(false);
    expect(final && isSafetyRefusal(final)).toBe(true);
  });

  it("writes reasons without long dashes", () => {
    const reasons = [checkAction(click, confirm, "stop"), checkAction(fill("x"), personal("card"), "stop"), checkAction(fill("x"), personal("name"), "complete")];

    for (const refusal of reasons) expect(refusal?.reason.includes(LONG_DASH)).toBe(false);
  });
});
