import { describe, expect, it } from "vitest";
import { ABOUT_SECTIONS, MENU_ITEMS } from "@/lib/siteMenu";

describe("site menu", () => {
  it("lists what is yours first, then what the site is", () => {
    expect(MENU_ITEMS.map((item) => item.label)).toEqual(["Your plans", "Your places", "How it works", "Agent evaluation", "Who made it", "Questions"]);
  });

  it("points every About item at a section that exists there", () => {
    const ids = new Set(ABOUT_SECTIONS.map((s) => s.id));
    const anchors = MENU_ITEMS.flatMap((item) => (item.href.startsWith("/about") ? [item.href.split("#")[1]] : []));
    expect(anchors).toHaveLength(3);
    expect(anchors.every((id) => ids.has(id))).toBe(true);
  });

  it("never mentions a team, a personal plan, a newsletter or a course", () => {
    expect(JSON.stringify([MENU_ITEMS, ABOUT_SECTIONS])).not.toMatch(/team|personal|concierge|by hand|newsletter|course/i);
  });
});
