import { expect, test } from "@playwright/test";

const NEWSLETTER_ACTION = "https://app.us17.list-manage.com/subscribe/post";

test.describe("site menu", () => {
  test("opens from the top right and leads to the newsletter form on the About page", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Menu" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("link", { name: "Subscribe to our newsletter" }).click();

    await expect(page).toHaveURL(/\/about#newsletter$/);
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("the newsletter form posts Mailchimp's fields in a new tab and needs a valid address", async ({ page }) => {
    await page.goto("/about#newsletter");
    const form = page.locator("form", { has: page.getByLabel("Email") });
    await expect(form).toHaveAttribute("action", NEWSLETTER_ACTION);
    await expect(form).toHaveAttribute("target", "_blank");
    await expect(page.getByLabel("Email")).toHaveAttribute("name", "MERGE0");
    await expect(page.getByLabel("First name")).toHaveAttribute("name", "MERGE1");
    await expect(page.getByLabel("First name")).toHaveAttribute("required", "");
    await expect(page.getByRole("radio", { name: "Budget" })).toHaveAttribute("required", "");
    await expect(page.getByLabel("Month", { exact: true })).toHaveAttribute("name", "MERGE5[month]");
    await expect(page.getByLabel("Day", { exact: true })).toHaveAttribute("name", "MERGE5[day]");
    await expect(page.getByRole("radio", { name: "Budget" })).toHaveAttribute("name", "group[15]");
    await expect(page.getByRole("radio", { name: "Time" })).toHaveAttribute("value", "2");
    await expect(form.locator('input[type=hidden][name="u"]')).toHaveValue("f1a473937afcbbe955a92b6dd");
    await expect(form.locator('input[type=hidden][name="id"]')).toHaveValue("5e705a1ac2");

    await page.getByLabel("Email").fill("not-an-email");
    const isValid = await page.getByLabel("Email").evaluate((el) => (el as HTMLInputElement).checkValidity());
    expect(isValid).toBe(false);
  });

  test("shows our own messages instead of the browser's pop-ups and sends nothing", async ({ page }) => {
    await page.goto("/about#newsletter");
    const form = page.locator("form", { has: page.getByLabel("Email") });
    await expect(form).toHaveAttribute("novalidate", "");
    await page.getByLabel("Email").fill("rawr@gmail.com");
    await page.getByLabel("First name").fill("   ");
    await page.getByRole("button", { name: "Send me Zurich outing ideas" }).click();

    await expect(page.getByText("Please add your first name.")).toBeVisible();
    await expect(page.getByText("Pick the one that fits you best.")).toBeVisible();
    await expect(page.getByLabel("First name")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("First name")).toBeFocused();
    expect(page.context().pages()).toHaveLength(1);

    await page.getByLabel("First name").fill("Lea");
    await expect(page.getByText("Please add your first name.")).toHaveCount(0);
  });

  test("closes with Escape and gives focus back to the button", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Menu" });
    await toggle.click();
    await expect(page.getByRole("link", { name: "Our mission" })).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(page.getByRole("link", { name: "Our mission" })).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test("Our team leads to its section on the About page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menu" }).click();

    await page.getByRole("link", { name: "Our team" }).click();

    await expect(page).toHaveURL(/\/about#team$/);
    await expect(page.getByRole("heading", { name: "Our team" })).toBeVisible();
  });

  test("is on the plan pages too", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  });
});

test.describe("about and help", () => {
  test("has the mission, team, why and help sections", async ({ page }) => {
    await page.goto("/about");
    for (const name of ["Our mission", "Our team", "Our why", "Our newsletter", "Need help?"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
  });

  test("the start page has a Find out more link to the About page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Find out more" }).click();
    await expect(page).toHaveURL(/\/about$/);
  });

  test("does not scroll sideways on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/about");
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBe(clientWidth);
  });
});

test.describe("customer feedback", () => {
  test("shows four pinned guest quotes with name and age", async ({ page }) => {
    await page.goto("/");
    const section = page.getByRole("region", { name: "What guests say" });
    await expect(section.getByRole("listitem")).toHaveCount(4);
    await expect(section.locator("blockquote")).toHaveCount(4);
    await expect(section.getByText("Lena")).toBeVisible();
    await expect(section.getByText("Example", { exact: true })).toHaveCount(0);
  });

  test("the notes sit beside the title on a wide screen", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones show the notes in a row below");
    await page.setViewportSize({ width: 1130, height: 900 });
    await page.goto("/");
    // The heading is a full-width block; measure the words themselves.
    const title = await page.getByRole("heading", { level: 1 }).evaluate((h) => {
      const range = document.createRange();
      range.selectNodeContents(h);
      const r = range.getBoundingClientRect();
      return { x: r.x, width: r.width };
    });
    const notes = page.getByRole("region", { name: "What guests say" }).getByRole("listitem");
    const first = await notes.nth(0).boundingBox();
    const last = await notes.nth(3).boundingBox();
    expect(title && first && last).toBeTruthy();
    expect(first!.x + first!.width).toBeLessThanOrEqual(title!.x + 10);
    expect(last!.x).toBeGreaterThanOrEqual(title!.x + title!.width - 10);
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBe(clientWidth);
  });

  test("does not make the phone page scroll sideways", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("region", { name: "What guests say" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBe(clientWidth);
  });
});

test.describe("personal plan paywall", () => {
  test("has one Inquire button at the top that leads to the inquiry form", async ({ page }) => {
    await page.goto("/personal");
    const cta = page.getByRole("link", { name: "Inquire" });
    await expect(cta).toHaveCount(1);
    await expect(cta).toHaveAttribute("href", "#request");

    await cta.click();
    await expect(page.getByRole("heading", { name: "Tell us about your visitors" })).toBeInViewport();
    await expect(page.getByRole("button", { name: "Inquire" })).toBeVisible();
  });

  test("shows rated quotes and answers to doubts, and no price", async ({ page }) => {
    await page.goto("/personal");
    await expect(page.getByRole("region", { name: "What guests say" }).getByRole("img", { name: /out of 5 stars/ }).first()).toBeVisible();
    await expect(page.getByText("Who makes the plan?")).toBeVisible();
    await expect(page.getByText(/CHF|price|pricing|payment|cost/i)).toHaveCount(0);
  });
});

test("the guest quotes on the start page show their star rating", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "What guests say" }).getByRole("img", { name: "5 out of 5 stars" }).first()).toBeVisible();
});
