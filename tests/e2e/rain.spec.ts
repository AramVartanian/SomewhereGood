import { expect, test } from "@playwright/test";

test("a rainy plan offers a rain-proof switch once in the chat", async ({ page }, testInfo) => {
  // The recorded plan has light rain in its forecast.
  await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
  await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

  if (testInfo.project.name === "mobile") await page.getByRole("button", { name: "Show chat and ideas" }).click();
  const rainSwitch = page.getByRole("button", { name: "Make it rain-proof", exact: true });
  await rainSwitch.click();
  await page.getByRole("button", { name: "Update plan" }).click();

  await expect(page.getByRole("button", { name: "Version 2 of 2" })).toBeEnabled();
  await expect(rainSwitch).toHaveCount(0);
});
