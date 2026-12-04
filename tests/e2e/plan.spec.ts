import { expect, test } from "@playwright/test";

const OCCASION = /What.s the occasion/;

test.describe("plan flow", () => {
  test("landing request streams steps, then shows the results canvas", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Somewhere\s*Good/ })).toBeVisible();

    await page.getByLabel(OCCASION).fill("Sushi then cocktails for 3 girls, money no issue");
    await page.getByRole("button", { name: "Plan it" }).click();

    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await expect(page.getByText("Your Saturday, step by step")).toBeVisible();
    await expect(page.getByTestId("plan-weather")).toContainText("4–9° · Evening: Light rain, 60%");
    await expect(page.getByText("4 min walk").first()).toBeVisible();
    await expect(page.getByText("Sushi at 19:30, then a four minute walk to proper cocktails.").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Ramen" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Japanese dinner" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();

    const mapsLink = page.getByRole("link", { name: /Open in Google Maps/ }).first();
    await expect(mapsLink).toHaveAttribute("href", /google\.com\/maps/);
    await expect(mapsLink).toHaveAttribute("target", "_blank");
    await expect(page.getByRole("link", { name: /Dive deeper/ })).toBeVisible();
  });

  test("shows the thinking screen with real steps first", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    await expect(page.getByText(/Reading the vibe|Cooking up the chicest girls' night in town/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    // Old links with the request in the URL still work, and the address bar gets tidied.
    await expect(page).toHaveURL(/\/plan$/);
  });

  test("a reload keeps the plan request without it being in the URL", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Coffee date on Sunday morning");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await expect(page.getByText("Coffee date on Sunday morning").first()).toBeVisible();
  });

  test("refining in chat updates the plan, marks new places and keeps versions", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

    await page.getByRole("button", { name: "Pin Fixture Sushi to keep it" }).click();
    await expect(page.getByRole("button", { name: "Unpin Fixture Sushi" })).toHaveAttribute("aria-pressed", "true");

    const composer = page.getByLabel("Change the plan");
    await composer.fill("Make it cheaper");
    await composer.press("Enter");

    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
    await expect(page.getByText("New", { exact: true }).first()).toBeVisible();
    const pager = page.getByRole("navigation", { name: "Plan versions" });
    await expect(pager).toContainText("Version 2 of 2");
    await pager.getByRole("button", { name: "Earlier version" }).click();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("shows a friendly error with retry when the backend fails", async ({ page }) => {
    await page.goto("/plan?q=fixture:error%20please&loc=Zurich");
    await expect(page.getByRole("heading", { name: "That did not work" })).toBeVisible();
    await expect(page.getByText(/Google Maps is not answering/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  test("a /plan link without a request goes back to the start", async ({ page }) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/$/);
  });

  test("results never scroll sideways", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBe(clientWidth);
  });
});

test.describe("questionnaire and personal plan", () => {
  test("the questionnaire builds a request and opens a plan", async ({ page }) => {
    await page.goto("/quiz");
    await page.getByRole("button", { name: "Parents" }).click();
    await expect(page.getByRole("heading", { name: "How many people?" })).toBeVisible();
    await page.getByRole("button", { name: "More people" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: /Under CHF 80/ }).click();
    await page.getByRole("button", { name: "A full day" }).click();
    await page.getByRole("button", { name: /City and around/ }).click();
    await page.getByRole("button", { name: "Culture & museums" }).click();
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Chill" }).click();
    await page.getByRole("button", { name: "Show my plan" }).click();

    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByText("You asked: “Parents, 3 people.", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("Dive deeper prefills the personal plan form", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await page.getByRole("link", { name: /Dive deeper/ }).click();
    await expect(page.getByRole("heading", { name: "A plan made by people who live here." })).toBeVisible();
    await expect(page.getByLabel("Anything we should know?")).toHaveValue(/Japanese dinner: Fixture Sushi/);
  });
});

test.describe("tappable planning", () => {
  test("a follow-up answer updates the current plan", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await expect(page.getByText("What music do you want later?").first()).toBeVisible();
    await page.getByRole("button", { name: "House/Techno" }).first().click();
    await expect(page.getByRole("heading", { name: "Fixture Rooftop" })).toBeVisible();
    await expect(page.getByText("Swapped the bar for a rooftop two minutes away, the rest stays as it was.").first()).toBeVisible();
  });

  test("the settings sheet replaces native dropdowns and updates the plan once", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await expect(page.locator("select")).toHaveCount(0);
    // The fixture plan is for Saturday: the row names that day unless today is Saturday.
    await page.getByRole("button", { name: /Add who, when and budget|Saturday/ }).click();
    const sheet = page.getByRole("dialog", { name: "Your plan settings" });
    await sheet.getByRole("button", { name: "Parents" }).click();
    await sheet.getByRole("button", { name: "This weekend" }).click();
    await sheet.getByRole("button", { name: "Update plan" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Parents · This weekend/ })).toBeVisible();
  });

  test("the plan says what it costs per person and cards show CHF", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const cost = page.getByTestId("plan-cost");
    await expect(cost).toContainText("About CHF 90 to 160 per person.");
    await cost.getByText("How we estimate").click();
    await expect(cost).toContainText("a guide, not a quote");

    const dinner = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Fixture Sushi" }) });
    await expect(dinner.getByText("CHF 40 to 70", { exact: true })).toBeVisible();
    await expect(page.getByText("about CHF 50 to 90").first()).toBeVisible();
    await expect(page.getByText("$$", { exact: false })).toHaveCount(0);
  });

  test("alternatives can replace the main pick", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "Fixture Ramen" })).toBeVisible();
    await page.getByRole("button", { name: "Use instead" }).click();
    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
  });
});

test.describe("routes and questionnaire details", () => {
  test("a leg in the timeline can be focused, and shows on the map", async ({ page }, testInfo) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const leg = page.getByRole("button", { name: /4 min walk/ });
    await leg.click();
    if (testInfo.project.name === "mobile") {
      await expect(page.getByRole("dialog", { name: "Map of your plan" })).toBeVisible();
    } else {
      await expect(leg).toHaveAttribute("aria-pressed", "true");
      await leg.click();
      await expect(leg).toHaveAttribute("aria-pressed", "false");
    }
  });

  test("cards show only the opening window that matters", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByText("Open at 19:30 · until 01:00")).toBeVisible();
  });

  test("single-choice questions move on by tap and accept own words", async ({ page }) => {
    await page.goto("/quiz");
    await expect(page.getByRole("button", { name: "Next" })).toHaveCount(0);
    await page.getByLabel("Or in your own words").fill("My cousins from Berlin");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("heading", { name: "How many people?" })).toBeVisible();
  });
});

test.describe("city picker", () => {
  test("the city comes from a list, not free text", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Tapas and a rooftop bar");
    await page.getByRole("button", { name: "City: Zurich" }).click();
    const list = page.getByRole("group", { name: "Choose a city" });
    await expect(list).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(1);
    await list.getByRole("button", { name: "Barcelona" }).click();
    await expect(list).toBeHidden();
    await expect(page.getByRole("button", { name: "City: Barcelona" })).toBeFocused();

    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByText(/· Barcelona/)).toBeVisible();
  });
});

test.describe("occasion first start", () => {
  test("shows one question and no details before anything is typed", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel(OCCASION)).toBeVisible();
    await expect(page.getByRole("button", { name: "Plan it" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "City: Zurich" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Date night" })).toBeVisible();
  });

  test("typing an occasion reveals the details with what we could read", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("My parents are visiting this weekend");
    await expect(page.getByRole("group", { name: "Details we plan for" })).toBeVisible();
    await expect(page.getByRole("button", { name: "City: Zurich" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Who: Parents" })).toBeVisible();
    await expect(page.getByRole("button", { name: "When: This weekend" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Budget: Any budget" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Plan it" })).toBeEnabled();
  });

  test("an example chip fills the text and the chips without submitting", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Night out" }).click();
    await expect(page.getByLabel(OCCASION)).toHaveValue("A night out with 3 friends tonight");
    await expect(page.getByRole("button", { name: "Who: Friends · 4" })).toBeVisible();
    await expect(page.getByRole("button", { name: "When: Tonight" })).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await page.getByLabel(OCCASION).pressSequentially(" please");
    await expect(page.getByLabel(OCCASION)).toHaveValue("A night out with 3 friends tonight please");
  });

  test("a chip changed by hand survives more typing", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel(OCCASION);
    await box.fill("Drinks with friends");
    await page.getByRole("button", { name: "When: Any time" }).click();
    await page.getByRole("dialog", { name: "When" }).getByRole("button", { name: "Tomorrow" }).click();
    await box.fill("Drinks with my parents tonight");
    await expect(page.getByRole("button", { name: "Who: Parents" })).toBeVisible();
    await expect(page.getByRole("button", { name: "When: Tomorrow" })).toBeVisible();
  });

  test("a detail that typing stops implying goes back to its default", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel(OCCASION);
    await box.fill("Dinner with my parents");
    await expect(page.getByRole("button", { name: "Who: Parents" })).toBeVisible();
    await box.fill("Dinner somewhere nice");
    await expect(page.getByRole("button", { name: "Who: Anyone" })).toBeVisible();
  });

  test("Enter plans it, Shift+Enter adds a line", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel(OCCASION);
    await box.fill("Coffee date");
    await box.press("Shift+Enter");
    await expect(box).toHaveValue("Coffee date\n");
    await expect(page).toHaveURL(/\/$/);
    await box.press("Enter");
    await expect(page).toHaveURL(/\/plan$/);
  });

  test("Plan it opens the plan", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Parents visiting" }).click();
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("the landing page never scrolls sideways, even with the details open", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Anniversary dinner for 2 tonight");
    await page.getByRole("button", { name: "Who: Partner" }).or(page.getByRole("button", { name: /^Who: A date/ })).click();
    await expect(page.getByRole("dialog", { name: "Who is coming" })).toBeVisible();
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBe(clientWidth);
  });

  test("after an example the details and Plan it are on screen without scrolling (phone)", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "phone layout");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Parents visiting" }).click();
    const plan = page.getByRole("button", { name: "Plan it" });
    await expect(page.getByRole("button", { name: "Who: Parents" })).toBeInViewport();
    await expect(page.getByRole("button", { name: "When: This weekend" })).toBeInViewport();
    await expect
      .poll(async () => {
        const box = await plan.boundingBox();
        return box ? box.y + box.height : 9999;
      })
      .toBeLessThanOrEqual(844);
    await expect(page.getByRole("button", { name: "Other examples" })).toBeVisible();
    // The tapped chip folded away, so focus moved to Plan it instead of the page.
    await expect(plan).toBeFocused();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
    await page.getByRole("button", { name: "Other examples" }).click();
    await expect(page.getByRole("button", { name: "Date night" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Parents visiting" })).toBeFocused();
  });

  test("opened pickers fit inside the screen", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Dinner with my parents");
    for (const chip of [/^Who:/, /^City:/]) {
      await page.getByRole("button", { name: chip }).click();
      const panel = page.getByRole("dialog").first();
      await expect(panel).toBeVisible();
      await expect
        .poll(async () => {
          const box = await panel.boundingBox();
          const height = await page.evaluate(() => window.innerHeight);
          return box ? box.y + box.height <= height : false;
        })
        .toBe(true);
      await page.keyboard.press("Escape");
    }
  });

  test("the typed card shows no square focus box around the text", async ({ page }) => {
    await page.goto("/");
    const box = page.getByLabel(OCCASION);
    await box.fill("Dinner with my parents");
    const outline = await box.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).toBe("none");
  });

  test("Other examples never shows over the person's own sentence", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Dinner with my aunt from Lisbon");
    await expect(page.getByRole("button", { name: "Other examples" })).toHaveCount(0);
    await expect(page.getByText("Real places, free and instant")).toBeVisible();
  });

  test("keyboard: Other examples hands focus to the first example, never the page", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "keyboard path");
    await page.goto("/");
    await page.getByRole("button", { name: "Date night" }).click();
    await expect(page.getByLabel(OCCASION)).toBeFocused();
    const other = page.getByRole("button", { name: "Other examples" });
    await other.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Parents visiting" })).toBeFocused();
    await page.getByRole("button", { name: "Night out" }).press("Enter");
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  });

  test("every detail chip shows a chevron", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel(OCCASION).fill("Dinner with my aunt from Lisbon");
    for (const name of [/^City:/, /^Who:/, /^When:/, /^Budget:/]) {
      await expect(page.getByRole("button", { name }).locator("svg.lucide-chevron-down")).toBeVisible();
    }
  });
});
