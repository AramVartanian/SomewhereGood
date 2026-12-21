import { expect, test } from "@playwright/test";

const PLAN_URL = "/plan?q=Sushi%20then%20cocktails&loc=Zurich";
const PLAN_TITLE = "A classy sushi dinner and drinks";
const CHAT_BAR = "section[aria-label='Chat with the agent']";
const MAX_COVERED_SHARE = 0.2;
const MAP_BUTTON_MAX_GAP_PX = 16;
/** Fixed elements above this line are the sticky header, not a bottom bar. */
const HEADER_ZONE_PX = 100;

test.describe("phone bottom bars", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the fixed bars cover at most a fifth of the screen and the map button sits just above the chat", async ({ page }) => {
    await page.goto(PLAN_URL);
    await expect(page.getByRole("heading", { name: PLAN_TITLE })).toBeVisible();
    await expect(page.locator(CHAT_BAR)).toBeVisible();

    const measured = await page.evaluate(
      ({ chatBar, headerZone }) => {
        const tops = Array.from(document.querySelectorAll<HTMLElement>("body *"))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return getComputedStyle(el).position === "fixed" && r.height > 0 && r.width > 0 && r.top > headerZone;
          })
          .map((el) => el.getBoundingClientRect().top);
        const chat = document.querySelector<HTMLElement>(chatBar)!.getBoundingClientRect();
        const mapButton = Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes("Map and route"));
        return { top: Math.min(...tops), height: window.innerHeight, chatTop: chat.top, mapBottom: mapButton ? mapButton.getBoundingClientRect().bottom : null };
      },
      { chatBar: CHAT_BAR, headerZone: HEADER_ZONE_PX },
    );

    const covered = (measured.height - measured.top) / measured.height;
    console.log(`covered share ${(covered * 100).toFixed(1)}%, chat top ${measured.chatTop}, map bottom ${measured.mapBottom}`);
    expect(covered).toBeLessThanOrEqual(MAX_COVERED_SHARE);
    // The map button needs a browser map key at build time; without one there is no button to place.
    if (measured.mapBottom !== null) {
      const gap = measured.chatTop - measured.mapBottom;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(MAP_BUTTON_MAX_GAP_PX);
    }
  });

  test("the last line is not hidden behind the chat bar", async ({ page }) => {
    await page.goto(PLAN_URL);
    await expect(page.getByRole("heading", { name: PLAN_TITLE })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const box = await page.getByText("Places, ratings, photos, opening hours and routes from Google Maps.").boundingBox();
    const chatTop = await page.locator(CHAT_BAR).evaluate((el) => el.getBoundingClientRect().top);
    expect(box!.y + box!.height).toBeLessThanOrEqual(chatTop);
  });
});
