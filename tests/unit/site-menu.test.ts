import { describe, expect, it } from "vitest";
import { ABOUT_SECTIONS, MENU_ITEMS, NEWSLETTER_FORM } from "@/lib/siteMenu";
import { FEEDBACK, feedbackToShow } from "@/lib/feedback";

describe("site menu", () => {
  it("lists mission, team, why, newsletter and help in the sketch's order", () => {
    // Arrange, Act
    const labels = MENU_ITEMS.map((item) => item.label);

    // Assert
    expect(labels).toEqual(["Our mission", "Our team", "Our why", "Subscribe to our newsletter", "Need help?"]);
  });

  it("sends the newsletter item straight to the Mailchimp sign-up link", () => {
    const newsletter = MENU_ITEMS.find((item) => item.label === "Subscribe to our newsletter");

    expect(newsletter?.href).toBe("https://app.us17.list-manage.com/subscribe?u=f1a473937afcbbe955a92b6dd&id=5e705a1ac2");
  });

  it("posts the newsletter form only to the team's Mailchimp list over https", () => {
    const url = new URL(NEWSLETTER_FORM.action);

    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("app.us17.list-manage.com");
    expect(url.pathname).toBe("/subscribe/post");
  });

  it("sends the same fields as Mailchimp's own form for this list", () => {
    expect(NEWSLETTER_FORM.hidden).toMatchObject({ u: "f1a473937afcbbe955a92b6dd", id: "5e705a1ac2" });
    expect(NEWSLETTER_FORM.fields).toEqual({
      email: "MERGE0",
      firstName: "MERGE1",
      birthdayMonth: "MERGE5[month]",
      birthdayDay: "MERGE5[day]",
      hurdle: "group[15]",
    });
    expect(NEWSLETTER_FORM.hurdleOptions.map((o) => o.value)).toEqual(["1", "2"]);
  });

  it("points every other menu item at a section that exists on the About page", () => {
    const ids = new Set(ABOUT_SECTIONS.map((s) => s.id));

    for (const item of MENU_ITEMS.filter((i) => !i.href.startsWith("https://"))) {
      const [path, hash] = item.href.split("#");
      expect(path).toBe("/about");
      expect(ids.has(hash)).toBe(true);
    }
  });
});

describe("feedbackToShow", () => {
  it("shows the four guest quotes with name and age", () => {
    const shown = feedbackToShow(FEEDBACK);

    expect(shown.kind).toBe("quotes");
    expect(shown.entries).toHaveLength(4);
  });

  it("falls back to planned-day notes if the quote list is empty", () => {
    const shown = feedbackToShow([]);

    expect(shown.kind).toBe("moments");
    expect(shown.entries).toHaveLength(4);
  });

  it("keeps every note free of long dashes", () => {
    for (const list of [FEEDBACK, []]) {
      expect(JSON.stringify(feedbackToShow(list).entries)).not.toMatch(/\u2014/);
    }
  });
});
