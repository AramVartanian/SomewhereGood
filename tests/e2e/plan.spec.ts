import { expect, test } from "@playwright/test";

test.describe("plan flow", () => {
  test("landing request streams steps, then shows the results canvas", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Somewhere\s*Good/ })).toBeVisible();

    await page.getByLabel("What do you want to do?").fill("Sushi then cocktails for 3 girls, money no issue");
    await page.getByRole("button", { name: "Plan it" }).click();

    await expect(page).toHaveURL(/\/plan\?q=Sushi/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await expect(page.getByText("Your plan, step by step")).toBeVisible();
    await expect(page.getByText("4 min walk")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Japanese dinner" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();

    const mapsLink = page.getByRole("link", { name: /Open in Google Maps/ }).first();
    await expect(mapsLink).toHaveAttribute("href", /google\.com\/maps/);
    await expect(mapsLink).toHaveAttribute("target", "_blank");
    await expect(page.getByRole("link", { name: /Dive deeper/ })).toBeVisible();
  });

  test("shows the thinking screen with real steps first", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    await expect(page.getByText("Understanding what you need")).toBeVisible();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("refining in chat adds a new result set with paging", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

    await page.getByRole("button", { name: "Pin Fixture Sushi to keep it" }).click();
    await expect(page.getByRole("button", { name: "Unpin Fixture Sushi" })).toHaveAttribute("aria-pressed", "true");

    const composer = page.getByLabel("Change the plan");
    await composer.fill("Make it cheaper");
    await composer.press("Enter");

    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
    const pager = page.getByRole("navigation", { name: "Result sets" });
    await expect(pager).toContainText("2 / 2");
    await pager.getByRole("button", { name: "Previous result set" }).click();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("shows a friendly error with retry when the backend fails", async ({ page }) => {
    await page.goto("/plan?q=fixture:error%20please&loc=Zurich");
    await expect(page.getByRole("heading", { name: "That did not work" })).toBeVisible();
    await expect(page.getByText(/Google Maps is not answering/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("a /plan link without a request goes back to the start", async ({ page }) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/$/);
  });

  test("results never scroll sideways", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBe(clientWidth);
  });
});

test.describe("questionnaire and personal plan", () => {
  test("the questionnaire builds a request and opens a plan", async ({ page }) => {
    await page.goto("/quiz");
    await page.getByRole("button", { name: "Parents" }).click();
    await expect(page.getByRole("heading", { name: "How many people?" })).toBeVisible();
    await page.getByRole("button", { name: "More people" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: /Under CHF 80/ }).click();
    await page.getByRole("button", { name: "A full day" }).click();
    await page.getByRole("button", { name: /City and around/ }).click();
    await page.getByRole("button", { name: "Culture & museums" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Chill" }).click();
    await page.getByRole("button", { name: "Show my plan" }).click();

    await expect(page).toHaveURL(/\/plan\?q=Parents%2C\+3\+people/);
    await expect(page).toHaveURL(/who=parents/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("Dive deeper prefills the personal plan form", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await page.getByRole("link", { name: /Dive deeper/ }).click();
    await expect(page.getByRole("heading", { name: "A plan made by people who live here." })).toBeVisible();
    await expect(page.getByLabel("Anything we should know?")).toHaveValue(/Japanese dinner: Fixture Sushi/);
  });
});
