import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const AFTER = path.join(process.cwd(), "docs", "evals", "planner-2026-12-04-claude-sonnet-5-5-after.json");

function percent(rate: number): string {
  const p = Math.round(rate * 1000) / 10;
  return `${Number.isInteger(p) ? p.toFixed(0) : p.toFixed(1)}%`;
}

test.describe("results page", () => {
  test("shows the planner figure that is in the report file", async ({ page }) => {
    const report = JSON.parse(readFileSync(AFTER, "utf8"));
    const overall = report.aggregate.constraints.overall;
    await page.goto("/results");
    await expect(page.getByRole("heading", { level: 1, name: "Does the agent keep its word?" })).toBeVisible();
    await expect(page.getByRole("main").getByText("Agent evaluation", { exact: true })).toBeVisible();
    await expect(page.getByText(percent(overall.rate), { exact: true }).first()).toBeVisible();
    await expect(page.getByText(`${overall.pass} of ${overall.applicable} checks`)).toBeVisible();
    await expect(page.getByRole("heading", { name: "The booking helper" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Booking helper results by model" })).toContainText("Haiku 5.5");
    await expect(page.getByRole("heading", { name: "What these numbers do not tell you" })).toBeVisible();
  });

  test("does not scroll sideways", async ({ page }) => {
    await page.goto("/results");
    await expect(page.getByRole("heading", { level: 1, name: "Does the agent keep its word?" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(scrollWidth).toBe(clientWidth);
  });

  test("is linked from the footer", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "About" }).getByRole("link", { name: "Agent evaluation" }).click();
    await expect(page).toHaveURL(/\/results$/);
  });
});

test.describe("privacy and impressum", () => {
  test("the privacy page renders and the footer links it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "About" }).getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
    await expect(page.getByText("Last updated 21 December 2026")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Who receives data" })).toBeVisible();
  });

  test("the privacy page covers shared links, the saved plan in the tab and how typed settings are read", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.getByText(/Shared links\./)).toBeVisible();
    await expect(page.getByText(/anyone with the link can open it/i)).toBeVisible();
    await expect(page.getByText(/sg:plan-state/)).toBeVisible();
    await expect(page.getByText(/without a model call/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your rights" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How long it is kept" })).toBeVisible();
    await expect(page.getByText(/newsletter|Mailchimp/i)).toHaveCount(0);
  });

  test("the impressum says it is not published and stays out of search and out of the footer while empty", async ({ page }) => {
    await page.goto("/impressum");
    await expect(page.getByText("Not yet published")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "About" }).getByRole("link", { name: "Impressum" })).toHaveCount(0);
  });

  test("the old personal plan address leads to the start page", async ({ page }) => {
    await page.goto("/personal");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByLabel("Describe your night out")).toBeVisible();
  });
});
