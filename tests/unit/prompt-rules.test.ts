import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT } from "@/lib/agent/prompt";

describe("system prompt rules for refinements and tight walks", () => {
  const text = SYSTEM_PROMPT[0].text;

  it("allows a short tram or bus ride under a tight walking limit and asks to say so", () => {
    expect(text).toContain("With a walking limit under 10 minutes");
    expect(text).toContain("short tram or bus ride");
  });

  it("asks a refinement reply to say what actually changed, and plainly when nothing did", () => {
    expect(text).toContain("what actually changed");
    expect(text).toContain("Never say something changed when it did not");
  });

  it("stays free of long dashes", () => {
    expect(text.includes(String.fromCharCode(8212))).toBe(false);
  });
});
