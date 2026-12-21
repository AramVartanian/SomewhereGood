import { expect, test, type Page } from "@playwright/test";

const ALENO = { provider: "aleno", label: "aleno", url: "https://example.ch/book", contactHref: null, prefilled: ["date", "partySize"] };
const PHONE = { provider: "contact", label: "phone or email", url: null, contactHref: "tel:+41441234567", prefilled: [] };

async function openPlan(page: Page, link: object = ALENO): Promise<{ lookups: () => string[] }> {
  const asked: string[] = [];
  await page.route("**/api/booking/detect", async (route) => {
    asked.push(route.request().postDataJSON().placeId);
    await route.fulfill({ json: { status: "ok", link } });
  });
  await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
  await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  return { lookups: () => asked };
}

const steps = (page: Page) => page.locator("#timeline-heading + ol");
const dinnerCard = (page: Page) => page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Fixture Sushi" }) });

test.describe("from plan to table", () => {
  test("Reserve opens the booking page in one click and names it first", async ({ page, context }) => {
    await context.route("https://example.ch/**", (route) => route.fulfill({ body: "booking" }));
    const { lookups } = await openPlan(page);
    const reserve = steps(page).getByRole("link", { name: /Reserve on aleno/ }).first();
    await expect(reserve).toHaveAttribute("href", "https://example.ch/book");
    expect(new Set(lookups()).size).toBe(lookups().length);
    const popup = page.waitForEvent("popup");
    await reserve.click();
    expect((await popup).url()).toBe("https://example.ch/book");
  });

  test("a booked stop stays booked after a reload", async ({ page, context }) => {
    await context.route("https://example.ch/**", (route) => route.fulfill({ body: "booking" }));
    await openPlan(page);
    await steps(page).getByRole("link", { name: /Reserve on aleno/ }).first().click();
    await expect(steps(page).getByText("Did you book it?")).toBeVisible();
    const saved = page.waitForResponse((r) => r.request().method() === "PATCH");
    await steps(page).getByRole("button", { name: /^Yes/ }).click();
    expect((await saved).ok()).toBe(true);
    await expect(steps(page).getByText("Booked").first()).toBeVisible();
    await page.reload();
    await expect(steps(page).getByText("Booked").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Book these" })).toHaveCount(0);
  });

  test("a place that books by phone shows the number on the button", async ({ page }) => {
    await openPlan(page, PHONE);
    await expect(dinnerCard(page).getByRole("link", { name: /Call \+41 44 123 45 67/ })).toHaveAttribute("href", "tel:+41441234567");
  });

  test("a step goes to its card", async ({ page }) => {
    await openPlan(page);
    await steps(page).getByRole("button", { name: /Fixture Bar/ }).first().click();
    await expect(page.getByRole("heading", { name: "Fixture Bar" })).toBeInViewport();
  });

  test("steps do not overflow sideways and Reserve is easy to tap", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await openPlan(page);
    const overflow = await steps(page).evaluate((ol) => ({ scroll: ol.scrollWidth, client: ol.clientWidth }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
    const box = await steps(page).getByRole("link", { name: /Reserve on aleno/ }).first().boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  });
});
