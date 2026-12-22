import { describe, expect, it } from "vitest";
import { footerLinks } from "@/lib/footerLinks";

describe("footerLinks", () => {
  it("links how it works, the results and privacy pages, and no Impressum", () => {
    expect(footerLinks().map((l) => l.href)).toEqual(["/about#how", "/results", "/privacy"]);
  });

  it("labels the results page for visitors", () => {
    expect(footerLinks()[1].label).toBe("Agent evaluation");
  });
});
