import { describe, expect, it } from "vitest";
import { ABOUT_SECTIONS, MENU_ITEMS, NEWSLETTER_URL } from "@/lib/siteMenu";
import { feedbackToShow, type Feedback } from "@/lib/feedback";

describe("site menu", () => {
  it("lists mission, team, why, newsletter and help in the sketch's order", () => {
    // Arrange, Act
    const labels = MENU_ITEMS.map((item) => item.label);

    // Assert
    expect(labels).toEqual(["Our mission", "Our team", "Our why", "Subscribe to our newsletter", "Need help?"]);
  });

  it("sends the newsletter item to the Mailchimp sign-up form in a new tab", () => {
    const newsletter = MENU_ITEMS.find((item) => item.label === "Subscribe to our newsletter");

    expect(newsletter).toMatchObject({ href: NEWSLETTER_URL, external: true });
    const url = new URL(NEWSLETTER_URL);
    expect(url.protocol).toBe("https:");
    expect(url.hostname.endsWith(".list-manage.com")).toBe(true);
    expect(url.pathname).toBe("/subscribe");
  });

  it("points every internal item at a section that exists on the About page", () => {
    const ids = new Set(ABOUT_SECTIONS.map((s) => s.id));

    const internal = MENU_ITEMS.filter((item) => !item.external);

    expect(internal.length).toBe(4);
    for (const item of internal) {
      const [path, hash] = item.href.split("#");
      expect(path).toBe("/about");
      expect(ids.has(hash)).toBe(true);
    }
  });
});

describe("feedbackToShow", () => {
  const real: Feedback[] = [{ name: "Anna", age: 34, quote: "Easy." }];

  it("shows real feedback everywhere", () => {
    expect(feedbackToShow(real, { isProduction: true })).toEqual({ entries: real, isExample: false });
  });

  it("shows nothing on production while there is no real feedback", () => {
    expect(feedbackToShow([], { isProduction: true })).toEqual({ entries: [], isExample: false });
  });

  it("shows labelled example cards on test links while there is no real feedback", () => {
    const shown = feedbackToShow([], { isProduction: false });

    expect(shown.isExample).toBe(true);
    expect(shown.entries.length).toBeGreaterThanOrEqual(3);
  });
});
