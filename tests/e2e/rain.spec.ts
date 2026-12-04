import { expect, test } from "@playwright/test";

test("a rainy plan offers a rain-proof switch once in the chat", async ({ page }) => {
  // The recorded plan has light rain in its forecast.
  await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
  await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

  const rainSwitch = page.getByRole("button", { name: "Make it rain-proof" });
  await expect(rainSwitch).toBeVisible();
  await rainSwitch.click();

  await expect(page.getByRole("navigation", { name: "Plan versions" })).toContainText("Version 2 of 2");
  await expect(rainSwitch).toHaveCount(0);
});
