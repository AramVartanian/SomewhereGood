import { expect, test } from "@playwright/test";

test.describe("what the visitor typed shows back", () => {
  test("the start page shows what it understood and the plan carries it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "or describe it in your own words" }).click();
    const understood = page.getByTestId("understood");
    await expect(understood).toHaveCount(0);

    await page.getByLabel("What do you feel like doing?").fill("brunch this Sunday for 6, about CHF 50 each");
    await expect(understood).toContainText("6 people");
    await expect(understood).toContainText("Sunday");
    await expect(understood).toContainText("CHF 50 each");

    const planRequest = page.waitForRequest((r) => r.url().endsWith("/api/plan") && r.method() === "POST");
    await page.getByRole("button", { name: "Plan it" }).click();
    const body = (await planRequest).postDataJSON();
    expect(body.context).toMatchObject({ when: "sunday", size: 6, budgetChf: 50 });

    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const row = page.getByRole("button", { name: /6 people.*Edit/ });
    await expect(row).toContainText("6 people");
    await expect(row).toContainText("CHF 50");
  });

  test("the guided start's last step shows what it read and sends it over the taps", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Tonight" }).click();
    await expect(page.getByRole("heading", { name: "What's the budget?" })).toBeVisible();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();

    const understood = page.getByTestId("understood");
    await expect(understood).toHaveCount(0);
    await page.getByLabel("Anything else").fill("Actually brunch this Sunday for 6, about CHF 50 each");
    await expect(understood).toContainText("6 people");
    await expect(understood).toContainText("Sunday");

    const planRequest = page.waitForRequest((r) => r.url().endsWith("/api/plan") && r.method() === "POST");
    await page.getByRole("button", { name: "Make my plan" }).click();
    const body = (await planRequest).postDataJSON();
    expect(body.context).toMatchObject({ when: "sunday", size: 6, budgetChf: 50 });
  });

  test("the edit sheet shows the typed amount and offers the coming weekdays", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "or describe it in your own words" }).click();
    await page.getByLabel("What do you feel like doing?").fill("brunch this Sunday for 6, about CHF 50 each");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

    await page.getByRole("button", { name: /6 people.*Edit/ }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("You said about CHF 50 each")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "This weekend" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: /^Tomorrow/ })).toBeVisible();
  });

  test("a chat message that names a size updates the settings row", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

    const planRequest = page.waitForRequest((r) => r.url().endsWith("/api/plan") && r.method() === "POST");
    const composer = page.getByLabel("Change the plan");
    await composer.fill("We are 8 now, CHF 40 per person");
    await composer.press("Enter");
    const body = (await planRequest).postDataJSON();
    expect(body.context).toMatchObject({ size: 8, budgetChf: 40 });

    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
    await expect(page.getByRole("button", { name: /8 people.*Edit/ })).toContainText("CHF 40 each");
  });
});
