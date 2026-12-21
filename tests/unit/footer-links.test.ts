import { describe, expect, it } from "vitest";
import { footerLinks } from "@/lib/footerLinks";
import { LEGAL } from "@/lib/legal";

const FILLED = { name: "Test Person", addressLines: ["Teststrasse 1"], email: "hello@example.test", phone: "" };

describe("footerLinks", () => {
  it("links the results and privacy pages, and not the Impressum while its fields are empty", () => {
    const hrefs = footerLinks(LEGAL).map((l) => l.href);
    expect(hrefs).toEqual(["/about#how", "/results", "/privacy"]);
  });

  it("adds the Impressum once name, address and email are filled", () => {
    expect(footerLinks(FILLED).map((l) => l.href)).toContain("/impressum");
  });

  it("keeps it out when only part of the details are filled", () => {
    expect(footerLinks({ ...FILLED, addressLines: [] }).map((l) => l.href)).not.toContain("/impressum");
  });

  it("labels the results page for visitors", () => {
    expect(footerLinks(LEGAL)[1].label).toBe("Agent evaluation");
  });
});
