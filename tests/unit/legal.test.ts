import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL, contactEmail } from "@/lib/legal";

describe("contact email", () => {
  it("ships with nothing invented", () => {
    expect(CONTACT_EMAIL).toBe("");
    expect(contactEmail()).toBeNull();
  });

  it("returns a filled address and treats blanks as empty", () => {
    expect(contactEmail("hello@example.test")).toBe("hello@example.test");
    expect(contactEmail("   ")).toBeNull();
  });
});
