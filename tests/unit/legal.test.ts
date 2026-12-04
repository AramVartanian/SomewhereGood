import { describe, expect, it } from "vitest";
import { contactEmail, isImpressumComplete, LEGAL, missingLegalFields, type LegalDetails } from "@/lib/legal";

const FILLED: LegalDetails = { name: "Test Person", addressLines: ["Teststrasse 1", "8000 Testort"], email: "hello@example.test", phone: "" };

describe("legal details", () => {
  it("ships with nothing invented: every required field is empty", () => {
    expect(missingLegalFields(LEGAL)).toEqual(["name", "address", "email"]);
    expect(isImpressumComplete(LEGAL)).toBe(false);
    expect(contactEmail(LEGAL)).toBeNull();
  });

  it("is complete when name, address and email are filled; phone is optional", () => {
    expect(missingLegalFields(FILLED)).toEqual([]);
    expect(isImpressumComplete(FILLED)).toBe(true);
    expect(contactEmail(FILLED)).toBe("hello@example.test");
  });

  it("treats blank strings and blank address lines as empty", () => {
    expect(missingLegalFields({ ...FILLED, name: "  ", addressLines: ["", "  "], email: " " })).toEqual(["name", "address", "email"]);
  });

  it("names only the missing field", () => {
    expect(missingLegalFields({ ...FILLED, email: "" })).toEqual(["email"]);
  });
});
