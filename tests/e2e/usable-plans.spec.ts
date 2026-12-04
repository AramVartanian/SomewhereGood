import { expect, test, type Page } from "@playwright/test";

const TITLE = "A classy sushi dinner and drinks";
const REQUEST = "Sushi then cocktails for three";

async function openPlan(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "or describe it in your own words" }).click();
  await page.getByLabel("What do you feel like doing?").fill(REQUEST);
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
    await page.getByRole("button", { name: "Pin Fixture Sushi to keep it" }).click();
    expect(planPosts).toBe(1);

    await page.reload();
    await expect(page.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(page.getByRole("button", { name: "Unpin Fixture Sushi" })).toHaveAttribute("aria-pressed", "true");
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
    // Use the Copy link popover rather than the system share sheet.
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }));
    await openPlan(page);

    await page.getByRole("button", { name: "Share" }).click();
    const field = page.getByLabel("Share link");
    await expect(field).toHaveValue(/\/p\/[A-Za-z0-9_-]{12}$/);
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=A%20classy%20sushi/);
    const link = await field.inputValue();

    const fresh = await browser.newContext();
    const shared = await fresh.newPage();
    await shared.goto(link);
    await expect(shared.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
    await expect(shared).toHaveTitle(`${TITLE} · Somewhere Good`);
    await expect(shared.getByText("A plan from a friend")).toBeVisible();
    await expect(shared.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    await expect(shared.getByRole("link", { name: "Make your own plan" }).first()).toHaveAttribute("href", "/");
    await expect(shared.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(shared.getByRole("button", { name: /Pin Fixture Sushi/ })).toHaveCount(0);
    expect(await shared.content()).not.toContain(REQUEST);
    await fresh.close();
  });

  test("an unknown share link is not found", async ({ page }) => {
    const response = await page.goto("/p/unknownXXXXX");
    expect(response?.status()).toBe(404);
  });
});
