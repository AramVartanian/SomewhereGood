import { expect, test, type Page } from "@playwright/test";

const OCCASION = "What's the occasion?";

async function openWho(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Parents visiting" }).click();
  await page.getByRole("button", { name: /^Who:/ }).click();
  const panel = page.getByRole("dialog", { name: "Who is coming" });
  await expect(panel).toBeVisible();
  // Measure only once the open animation has finished.
  await expect.poll(() => panel.evaluate((el) => el.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
  return panel;
}

test.describe("pickers", () => {
  test("each panel has a title, and Who has a separate group size section", async ({ page }) => {
    const panel = await openWho(page);
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Who is coming", { exact: true })).toBeVisible();
    const size = panel.getByRole("group", { name: "Group size" });
    await expect(size.getByText("Group size", { exact: true })).toBeVisible();
    await expect(size.getByText("Not set")).toBeVisible();
    await size.getByRole("button", { name: "More people" }).click();
    await expect(size.getByText("people", { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Parents" })).toHaveAttribute("aria-pressed", "true");
  });

  test("the group size buttons are at least 44px", async ({ page }) => {
    const panel = await openWho(page);
    for (const name of ["Fewer people", "More people"]) {
      const box = await panel.getByRole("button", { name }).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("on desktop the panel lines up with its chip and stays inside the card", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "popover layout");
    for (const chip of [/^Who:/, /^City:/, /^When:/, /^Budget:/]) {
      await page.goto("/");
      await page.getByRole("button", { name: "Parents visiting" }).click();
      const trigger = page.getByRole("button", { name: chip });
      await trigger.click();
      const panelBox = await page.getByRole("dialog").boundingBox();
      const chipBox = await trigger.boundingBox();
      const cardBox = await page.locator("form").boundingBox();
      if (!panelBox || !chipBox || !cardBox) throw new Error("missing layout boxes");
      const leftAligned = Math.abs(panelBox.x - chipBox.x) <= 1;
      const rightAligned = Math.abs(panelBox.x + panelBox.width - (chipBox.x + chipBox.width)) <= 1;
      expect(leftAligned || rightAligned).toBe(true);
      expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1);
    }
  });

  test("on a phone the picker is a bottom sheet that Done, Escape and the backdrop close", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "bottom sheet");
    const panel = await openWho(page);
    await expect(panel).toHaveAttribute("aria-modal", "true");
    const box = await panel.boundingBox();
    const viewport = page.viewportSize();
    expect(box?.x).toBe(0);
    expect(box?.width).toBe(viewport?.width);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeCloseTo(viewport?.height ?? 0, 0);

    await panel.getByRole("button", { name: "Done" }).click();
    await expect(panel).toBeHidden();
    await expect(page.getByRole("button", { name: /^Who:/ })).toBeFocused();

    await page.getByRole("button", { name: /^Who:/ }).click();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();

    await page.getByRole("button", { name: /^Who:/ }).click();
    await page.mouse.click(190, 60);
    await expect(panel).toBeHidden();
  });

  test("the sheet keeps Tab inside", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "bottom sheet");
    const panel = await openWho(page);
    await expect(panel.getByRole("button", { name: "Parents" })).toBeFocused();
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => Boolean(document.activeElement?.closest("[role=dialog]")));
      expect(inside).toBe(true);
    }
    await expect(page.getByLabel(OCCASION)).not.toBeFocused();
  });
});
