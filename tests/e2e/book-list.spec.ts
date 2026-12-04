import { expect, test, type Page } from "@playwright/test";

const FOUND = {
  status: "ok",
  link: { provider: "aleno", label: "aleno", url: "https://example.ch/book", contactHref: null, prefilled: ["date", "partySize"] },
};

async function openPlan(page: Page): Promise<{ lookups: () => number }> {
  let count = 0;
  await page.route("**/api/booking/detect", async (route) => {
    count += 1;
    await route.fulfill({ json: FOUND });
  });
  await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
  await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  return { lookups: () => count };
}

test.describe("from plan to table", () => {
  test("the plan ends with a Book these list with a Reserve action", async ({ page }) => {
    await openPlan(page);
    const list = page.getByTestId("book-list");
    await expect(list.getByRole("heading", { name: "Book these" })).toBeVisible();
    const row = list.getByRole("listitem").filter({ hasText: "Fixture Sushi" });
    await expect(row).toContainText("19:30");
    await expect(row.getByRole("button", { name: "Reserve" })).toBeVisible();
    await expect(list).toContainText("Nothing is booked until you confirm there");
    await expect(list.getByRole("button", { name: /Reserve/ }).first()).toBeVisible();
  });

  test("the timeline has Reserve controls with an accessible name", async ({ page }) => {
    await openPlan(page);
    await expect(page.getByRole("button", { name: "Reserve at Fixture Sushi" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reserve at Fixture Bar" })).toBeVisible();
  });

  test("one place is looked up once, however many Reserve buttons it has", async ({ page }) => {
    const { lookups } = await openPlan(page);
    await page.getByRole("button", { name: "Reserve at Fixture Sushi" }).click();
    await expect(page.getByRole("link", { name: /Open booking page/ }).first()).toBeVisible();
    expect(lookups()).toBe(1);
    // The list shares the answer: its row for that place shows the result instead of a second Reserve.
    const row = page.getByTestId("book-list").getByRole("listitem").filter({ hasText: "Fixture Sushi" });
    await expect(row.getByRole("link", { name: /Open booking page/ })).toBeVisible();
    await expect(row.getByRole("button", { name: /Reserve/ })).toHaveCount(0);
    await expect(row).toContainText("Through aleno");
    await page.waitForTimeout(300);
    expect(lookups()).toBe(1);
  });

  test("timeline rows do not overflow sideways", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openPlan(page);
    const overflow = await page.locator("#timeline-heading + ol").evaluate((ol) => ({ scroll: ol.scrollWidth, client: ol.clientWidth }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
    const button = page.getByRole("button", { name: "Reserve at Fixture Sushi" });
    const box = await button.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });

  test("a place that books by phone shows the number on the button", async ({ page }) => {
    await page.route("**/api/booking/detect", (route) =>
      route.fulfill({ json: { status: "ok", link: { provider: "contact", label: "phone or email", url: null, contactHref: "tel:+41441234567", prefilled: [] } } }),
    );
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    const list = page.getByTestId("book-list");
    await list.getByRole("button", { name: "Reserve" }).first().click();
    const call = list.getByRole("link", { name: "Call +41 44 123 45 67" });
    await expect(call).toBeVisible();
    await expect(call).toHaveAttribute("href", "tel:+41441234567");
  });
});
