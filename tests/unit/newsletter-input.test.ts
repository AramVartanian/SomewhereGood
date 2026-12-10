import { describe, expect, it } from "vitest";
import { NAME_MAX_LENGTH, NAME_PATTERN, cleanDigits, cleanEmail, cleanName } from "@/lib/newsletterInput";

describe("newsletter input cleaning", () => {
  it("strips markup and control characters from names and squeezes spaces", () => {
    expect(cleanName("  <b>Lea</b>\u0007   Müller ")).toBe("bLea/b Müller");
  });

  it("caps the name length", () => {
    expect(cleanName("a".repeat(80))).toHaveLength(NAME_MAX_LENGTH);
  });

  it("leaves nothing of a name made only of spaces, so the required check fails", () => {
    expect(cleanName("   \t ")).toBe("");
  });

  it("removes spaces from emails and lowercases them", () => {
    expect(cleanEmail("  Lea.Muller @Example.COM ")).toBe("lea.muller@example.com");
  });

  it("keeps only two digits for birthday parts", () => {
    expect(cleanDigits(" 0a7x9")).toBe("07");
  });

  it("name pattern accepts names in any language and rejects digits and symbols", () => {
    const pattern = new RegExp(`^(?:${NAME_PATTERN})$`, "v");
    expect(pattern.test("Zoë O'Neill-Šimić")).toBe(true);
    expect(pattern.test("Lea2")).toBe(false);
    expect(pattern.test("lea@x")).toBe(false);
  });
});
