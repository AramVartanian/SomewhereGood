import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** A little longer than the hold the delete buttons ask for. */
const HOLD = 900;

const TITLE = "A classy sushi dinner and drinks";
const CHANGED = "A cheaper take on your night";

async function plan(page: Page, request = "Sushi then cocktails"): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Describe your night out").fill(request);
  await page.getByRole("button", { name: "Plan it" }).click();
  await expect(page).toHaveURL(/\/plan\/[0-9a-f-]{36}$/);
}

const isPlanned = (page: Page, title = TITLE) => expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 20_000 });

async function change(page: Page, text: string): Promise<void> {
  await page.getByLabel("Change the plan").fill(text);
  await page.getByLabel("Change the plan").press("Enter");
}

function countPlanning(page: Page): () => number {
  let count = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === "/api/plan") count += 1;
  });
  return () => count;
}

test.describe("a plan does not get lost", () => {
  test("Back, another tab and a reopened tab show it with its versions", async ({ page, context }) => {
    const planned = countPlanning(page);
    await plan(page);
    await isPlanned(page);
    await change(page, "Make it cheaper please");
    await isPlanned(page, CHANGED);
    const address = page.url();

    await page.getByRole("link", { name: "Somewhere Good, home" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goBack();
    await isPlanned(page, CHANGED);
    expect(planned()).toBe(2);
    await page.close();

    const tab = await context.newPage();
    const plannedAgain = countPlanning(tab);
    await tab.goto(address);
    await isPlanned(tab, CHANGED);
    await tab.getByRole("button", { name: "Version 2 of 2" }).click();
    await tab.getByRole("list", { name: "Plan versions" }).getByRole("button", { name: TITLE }).click();
    await isPlanned(tab);
    await expect(tab.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    expect(plannedAgain()).toBe(0);
  });

  test("leaving while it plans: the plan is there on return", async ({ page, context }) => {
    await plan(page, "fixture:slow sushi");
    await expect(page.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    await page.waitForTimeout(1_200);
    const address = page.url();
    await page.close();
    const tab = await context.newPage();
    const planned = countPlanning(tab);
    await tab.goto(address);
    await expect(tab.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    await isPlanned(tab);
    expect(planned()).toBe(0);
  });

  test("Stop ends the first run and a change", async ({ page }) => {
    await plan(page, "fixture:slow sushi");
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByRole("heading", { name: "Stopped" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Plan it after all" })).toBeVisible();

    await plan(page);
    await isPlanned(page);
    await change(page, "fixture:slow cheaper");
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByLabel("Change the plan")).toBeVisible();
    await page.waitForTimeout(1_500);
    await isPlanned(page);
    await page.reload();
    await isPlanned(page);
    await expect(page.getByRole("button", { name: /Version/ })).toHaveCount(0);
  });

  test("offline keeps the plan readable and says so", async ({ page, context }) => {
    await plan(page);
    await isPlanned(page);
    await context.setOffline(true);
    await expect(page.getByText(/You are offline/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await context.setOffline(false);
    await expect(page.getByText(/You are offline/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
  });

  test("coming back offline to a plan opened from its address keeps it on screen", async ({ page, context }) => {
    await plan(page);
    await isPlanned(page);
    const tab = await context.newPage();
    await tab.clock.install();
    await tab.goto(page.url());
    await isPlanned(tab);
    await context.setOffline(true);
    await tab.clock.fastForward(60_000);
    await tab.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await tab.clock.fastForward(1_000);
    await isPlanned(tab);
    await context.setOffline(false);
  });

  test("an unknown plan address says so", async ({ page }) => {
    await page.goto("/plan/11111111-1111-4111-8111-111111111111");
    await expect(page.getByRole("heading", { name: /not here|no longer|gone/i })).toBeVisible();
  });
});

test.describe("Your plans", () => {
  test("starts empty and says how to fill it", async ({ page }) => {
    await page.goto("/plans");
    await expect(page.getByRole("heading", { name: "No plans yet" })).toBeVisible();
    await page.getByRole("link", { name: "Plan a day" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("lists a plan on its own, saves it, and deletes it with Undo", async ({ page }) => {
    await plan(page);
    await isPlanned(page);
    const address = page.url();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");

    await page.goto("/plans");
    const saved = page.getByRole("region", { name: "Saved" });
    await expect(saved.getByRole("link", { name: new RegExp(TITLE) })).toContainText("New York · Saturday");
    // A tap alone only says how to delete; holding deletes.
    await saved.getByRole("button", { name: /^Delete/ }).click();
    await expect(saved.getByRole("button", { name: /^Delete/ })).toContainText("Hold to delete");
    await expect(saved).toBeVisible();
    await saved.getByRole("button", { name: /^Delete/ }).click({ delay: HOLD });
    await expect(page.getByRole("heading", { name: "No plans yet" })).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(saved).toBeVisible();

    // Also when the visitor goes on to another page before Undo has passed.
    const gone = page.waitForResponse((r) => r.request().method() === "DELETE", { timeout: 15_000 });
    await saved.getByRole("button", { name: /^Delete/ }).click({ delay: HOLD });
    await page.getByRole("link", { name: "Somewhere Good, home" }).click();
    expect((await gone).ok()).toBe(true);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(address);
    await expect(page.getByRole("heading", { name: TITLE })).toHaveCount(0);
  });
});

test.describe("Your places", () => {
  test("the first heart explains itself once, and a place starts a new plan", async ({ page }) => {
    await plan(page);
    await isPlanned(page);
    await page.getByRole("button", { name: "Save Fixture Sushi to Your places" }).click();
    await expect(page.getByText(/Saved to Your places\. The agent also keeps it/)).toBeVisible();

    await page.goto("/places");
    const zurich = page.getByRole("region", { name: "New York" });
    await expect(zurich.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    await expect(zurich.getByRole("link", { name: /Google Maps/ })).toHaveAttribute("href", /google/);
    await zurich.getByRole("button", { name: /Plan a day around this/ }).click();
    await expect(page.getByLabel("Describe your night out")).toHaveValue("A day around Fixture Sushi");

    await page.goto("/places");
    await page.getByRole("button", { name: "Remove Fixture Sushi" }).click({ delay: HOLD });
    await expect(page.getByRole("heading", { name: "No places yet" })).toBeVisible();
  });
});

test("the PDF downloads under the plan's name", async ({ page }) => {
  await plan(page);
  await isPlanned(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("a-classy-sushi-dinner-and-drinks.pdf");
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(page.getByRole("button", { name: "Downloaded" })).toBeVisible();
});
