import { expect, test } from "@playwright/test";

test.describe("header links on a wide screen", () => {
  test.skip(({ isMobile }) => isMobile, "On a phone the links live in the menu");

  test("the main links sit in the middle of the header", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const [name, href] of [["How it works", "/about#how"], ["Your plans", "/plans"], ["Your places", "/places"], ["Agent evaluation", "/results"]]) {
      await expect(nav.getByRole("link", { name })).toHaveAttribute("href", href);
    }
    await nav.getByRole("link", { name: "Your places" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your places" })).toBeVisible();
  });
});

test.describe("site menu on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "On a wide screen the links sit in the header");

  test("lists what is yours and what the site is", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Menu" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    for (const [name, href] of [["Your plans", "/plans"], ["Your places", "/places"], ["Agent evaluation", "/results"]]) {
      await expect(page.getByRole("link", { name }).first()).toHaveAttribute("href", href);
    }
    await page.getByRole("link", { name: "Your places" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your places" })).toBeVisible();
  });

  test("closes with Escape and gives focus back to the button", async ({ page }) => {
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Menu" });
    await toggle.click();
    const menu = page.getByRole("navigation", { name: "Site" });
    await expect(menu.getByRole("link", { name: "How it works" })).toBeVisible();

    await page.keyboard.press("Escape");

    await expect(menu.getByRole("link", { name: "How it works" })).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test("Who made it leads to its section on the About page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menu" }).click();

    await page.getByRole("link", { name: "Who made it" }).click();

    await expect(page).toHaveURL(/\/about#who$/);
    await expect(page.getByRole("heading", { name: "Who made it" })).toBeVisible();
  });

  test("is on the plan pages too", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
  });
});

test.describe("about and help", () => {
  test("has the what, how, who and questions sections", async ({ page }) => {
    await page.goto("/about");
    for (const name of ["What it is", "How it works", "Who made it", "Questions"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/personal plan|our team|by hand|newsletter|course/i)).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/AramVartanian");
    await expect(page.getByRole("main").getByRole("link", { name: /LinkedIn/ })).toHaveAttribute("href", /linkedin\.com/);
    await expect(page.getByRole("main").getByText("Designed and built by Aram Vartanian.")).toBeVisible();
  });

  test("the photo is credited on the About page", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("link", { name: "Uran Wang on Unsplash" })).toHaveAttribute("href", /unsplash\.com/);
  });

  test("does not scroll sideways on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/about");
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBe(clientWidth);
  });
});

test.describe("start page stays calm", () => {
  test("shows no guest quotes or ratings", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("blockquote")).toHaveCount(0);
    await expect(page.getByRole("img", { name: /out of 5 stars/ })).toHaveCount(0);
  });

  test("the header has no personal plan link on any page", async ({ page }) => {
    await page.goto("/about");
    await expect(page.getByRole("link", { name: "Let us plan it for you" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Somewhere Good, home" })).toHaveText("Somewhere Good");
  });
});
