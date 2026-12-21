import { expect, test, type Page } from "@playwright/test";

const TITLE = "A classy sushi dinner and drinks";
const REQUEST = "Sushi then cocktails for three";

async function openPlan(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByLabel("Describe your night out").fill(REQUEST);
  await page.getByRole("button", { name: "Plan it" }).click();
  await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
}

test.describe("reload keeps the plan", () => {
  test("a reload shows the same plan without asking the planner again", async ({ page }) => {
    let planPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/plan") planPosts += 1;
    });

    await openPlan(page);
    await page.getByRole("button", { name: "Save Fixture Sushi to Your places" }).click();
    expect(planPosts).toBe(1);

    await page.reload();
    await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove Fixture Sushi from Your places" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Sushi at 19:30, then a four minute walk to proper cocktails.").first()).toBeAttached();
    await page.waitForTimeout(500);
    expect(planPosts).toBe(1);
  });

  test("a new plan from the start page starts fresh", async ({ page }) => {
    let planPosts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === "/api/plan") planPosts += 1;
    });
    await openPlan(page);
    await openPlan(page);
    expect(planPosts).toBe(2);
  });
});

test.describe("sharing a plan", () => {
  test("the Share button makes a link that opens the plan in a fresh browser", async ({ page, browser }) => {
    await openPlan(page);

    await page.getByRole("button", { name: "Share" }).click();
    const field = page.getByLabel("Share link");
    await expect(field).toHaveValue(/\/p\/[A-Za-z0-9_-]{12}$/);
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=A%20classy%20sushi/);
    await expect(page.getByRole("link", { name: "Email" })).toHaveAttribute("href", /^mailto:/);
    const link = await field.inputValue();
    // The share link must not give away the address that can change the plan.
    expect(link).not.toContain(new URL(page.url()).pathname.split("/").pop());

    const fresh = await browser.newContext();
    const shared = await fresh.newPage();
    await shared.goto(link);
    await expect(shared.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
    await expect(shared).toHaveTitle(`${TITLE} · Somewhere Good`);
    await expect(shared.getByText(/An agent put it together from Google Maps places/)).toBeVisible();
    await expect(shared.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    await expect(shared.getByRole("link", { name: "Make your own plan" }).first()).toHaveAttribute("href", "/");
    await expect(shared.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(shared.getByRole("button", { name: /Save Fixture Sushi/ })).toHaveCount(0);
    expect(await shared.content()).not.toContain(REQUEST);
    await fresh.close();
  });

  test("an unknown share link is not found", async ({ page }) => {
    const response = await page.goto("/p/unknownXXXXX");
    expect(response?.status()).toBe(404);
  });
});
