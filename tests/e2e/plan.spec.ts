import { expect, test, type Page } from "@playwright/test";

const PLAN_HEADING = "A classy sushi dinner and drinks";

/** Answer the guided start from question 1 to the end. */
async function completeFlow(page: Page) {
  await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
  await page.getByRole("button", { name: "Friends" }).click();
  await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
  await page.getByRole("button", { name: "More people" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "When is it happening?" })).toBeVisible();
  await page.getByRole("button", { name: "Tonight" }).click();
  await expect(page.getByRole("heading", { name: "What's the budget?" })).toBeVisible();
  await page.getByRole("button", { name: /No limit/ }).click();
  await expect(page.getByRole("heading", { name: "How far can it be?" })).toBeVisible();
  await page.getByRole("button", { name: /City and around/ }).click();
  await expect(page.getByRole("heading", { name: "How are you feeling?" })).toBeVisible();
  await page.getByLabel("Or in your own words").fill("glam, then dancing");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "What are you into?" })).toBeVisible();
  await page.getByRole("button", { name: "Nightlife" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();
  await page.getByLabel("Anything else").fill("Sushi first, close to the lake.");
  await page.getByRole("button", { name: "Make my plan" }).click();
}

async function expectNoSidewaysScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBe(clientWidth);
}

test.describe("landing", () => {
  test("shows one obvious action and a short how it works", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Somewhere");
    await expect(page.getByRole("link", { name: "Start planning" })).toBeVisible();
    await expect(page.getByText("Free. Takes about a minute.")).toBeVisible();
    const steps = page.getByRole("list").filter({ hasText: "Answer a few taps" }).getByRole("listitem");
    await expect(steps).toHaveText(["Answer a few taps", "We find real places", "Get your plan"]);
    await expectNoSidewaysScroll(page);
  });

  test("Start planning opens the first question on /start", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Start planning" }).click();
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
    await expect(page.getByText("Step 1 of 8")).toBeVisible();
  });

  test("the own-words link opens a text card, focuses it, and plans from it", async ({ page }, testInfo) => {
    await page.goto("/");
    const link = page.getByRole("button", { name: "or describe it in your own words" });
    await expect(link).toHaveAttribute("aria-expanded", "false");
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await link.click();
    await expect(link).toHaveAttribute("aria-expanded", "true");
    if (testInfo.project.name === "desktop") expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    const text = page.getByLabel("What do you feel like doing?");
    await expect(text).toBeFocused();
    const planIt = page.getByRole("button", { name: "Plan it" });
    await expect(planIt).toBeDisabled();
    const planItBox = (await planIt.boundingBox())!;
    if (testInfo.project.name === "mobile") expect(planItBox.y + planItBox.height).toBeLessThanOrEqual(420);
    await expectNoSidewaysScroll(page);
    await text.fill("Sushi then cocktails");
    await planIt.click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();
  });

  test("the old questionnaire address leads to the guided start", async ({ page }) => {
    await page.goto("/quiz");
    await expect(page).toHaveURL(/\/start$/);
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
  });
});

test.describe("plan flow", () => {
  test("the guided start ends in a plan", async ({ page }) => {
    await page.goto("/start");
    await completeFlow(page);
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();
    await expect(page.getByText("You asked: “Friends, 3 people. When: Tonight.", { exact: false })).toBeVisible();
    await expect(page.getByText("Your Saturday, step by step")).toBeVisible();
    await expect(page.getByText("4 min walk").first()).toBeVisible();
    await expect(page.getByText("Sushi at 19:30, then a four minute walk to proper cocktails.").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Ramen" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Japanese dinner" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fixture Sushi" })).toBeVisible();
    await expect(page.getByTestId("plan-weather")).toContainText("4–9° · Evening: Light rain, 60%");
    const mapsLink = page.getByRole("link", { name: /Open in Google Maps/ }).first();
    await expect(mapsLink).toHaveAttribute("href", /google\.com\/maps/);
  });

  test("shows where you are, moves focus to each new question, and has no skip on who", async ({ page }) => {
    await page.goto("/start");
    await expect(page.getByText("Step 1 of 8")).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByText("Step 2 of 8")).toBeVisible();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeFocused();
    await expect(page.getByRole("progressbar", { name: "Progress" })).toHaveAttribute("aria-valuetext", "Step 2 of 8");
    await expect(page.getByRole("button", { name: "Skip" })).toBeVisible();
  });

  test("skipping sends no value for that question", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Parents" }).click();
    for (const heading of ["How many of you?", "When is it happening?", "What's the budget?", "How far can it be?", "How are you feeling?", "What are you into?"]) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await page.getByRole("button", { name: "Skip" }).click();
    }
    await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByText("You asked: “Parents.”", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();
  });

  test("a skipped answer stays skipped after going back and forward", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    await page.getByRole("button", { name: "More people" }).click();
    await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "When is it happening?" })).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: "Tonight" }).click();
    await expect(page.getByRole("heading", { name: "What's the budget?" })).toBeVisible();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page.getByText("You asked: “Friends. When: Tonight.”", { exact: false })).toBeVisible();
  });

  test("the last question has no skip and keeps what was typed", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
    await page.getByLabel("Anything else").fill("Sushi near the lake");
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    const stored = await page.evaluate(() => sessionStorage.getItem("sg:plan-request"));
    expect(new URLSearchParams(stored ?? "").get("q")).toContain("Sushi near the lake");
  });

  test("the first question takes focus when the page opens", async ({ page }) => {
    await page.goto("/start");
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeFocused();
  });

  test("on a phone the actions stay in the same place and inside the screen", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "pinned actions are a phone layout");
    await page.goto("/start");
    const viewportHeight = page.viewportSize()?.height ?? 0;
    await page.getByLabel("Or in your own words").fill("Cousins");
    const nextBox = async () => (await page.getByRole("button", { name: "Next" }).boundingBox())!;
    const firstY = (await nextBox()).y;
    await page.getByRole("button", { name: "Next" }).click();
    expect(Math.abs((await nextBox()).y - firstY)).toBeLessThan(1);
    for (const heading of ["How many of you?", "When is it happening?", "What's the budget?", "How far can it be?", "How are you feeling?"]) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
      await page.getByRole("button", { name: "Skip" }).click();
    }
    await expect(page.getByRole("heading", { name: "What are you into?" })).toBeVisible();
    await page.getByRole("button", { name: "Drinks" }).click();
    const box = await nextBox();
    expect(box.y + box.height).toBeLessThanOrEqual(viewportHeight);
    expect(Math.abs(box.y - firstY)).toBeLessThan(1);
  });

  test("back on the first question returns to the landing page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Start planning" }).click();
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
    await page.getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Start planning" })).toBeVisible();
  });

  test("the guided start never scrolls sideways", async ({ page }) => {
    await page.goto("/start");
    await expectNoSidewaysScroll(page);
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

  test("shows the thinking screen with real steps first", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    await expect(page.getByText(/Reading the vibe|Cooking up the chicest girls' night in town/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    // Old links with the request in the URL still work, and the address bar gets tidied.
    await expect(page).toHaveURL(/\/plan$/);
  });

  test("the footer sits at the bottom edge of the screen on a short step", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the pinned action bar changes the phone layout");
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    const footer = (await page.getByRole("contentinfo").boundingBox())!;
    const viewportHeight = page.viewportSize()?.height ?? 0;
    expect(Math.abs(footer.y + footer.height - viewportHeight)).toBeLessThan(1);
  });

  test("the thinking card shows chips for tapped answers and the typed sentence for own words", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "When is it happening?" })).toBeVisible();
    await page.getByRole("button", { name: "Tonight" }).click();
    await expect(page.getByRole("heading", { name: "What's the budget?" })).toBeVisible();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page.getByRole("heading", { name: "Finding somewhere good" })).toBeVisible();
    const planningFor = page.getByRole("region", { name: "Planning for" });
    await expect(planningFor.getByText("Friends", { exact: true })).toBeVisible();
    await expect(planningFor.getByText("Tonight", { exact: true })).toBeVisible();
    await expect(planningFor.getByText("When: Tonight", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();

    await page.goto("/");
    await page.getByRole("button", { name: "or describe it in your own words" }).click();
    await page.getByLabel("What do you feel like doing?").fill("Sushi then cocktails by the lake");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByRole("region", { name: "Planning for" }).getByText("“Sushi then cocktails by the lake”")).toBeVisible();
  });

  test("a reload keeps the plan request without it being in the URL", async ({ page }) => {
    await page.goto("/start");
    await completeFlow(page);
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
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

test.describe("personal plan", () => {
  test("Dive deeper leads to the personal plan form with the Mailchimp fields", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await page.getByRole("link", { name: /Dive deeper/ }).click();
    await expect(page.getByRole("heading", { name: "Tell us about your visitors" })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveAttribute("name", "MERGE0");
    await expect(page.getByLabel("First name")).toHaveAttribute("required", "");
    await expect(page.getByLabel("What usually makes it harder to plan an outing?")).toHaveAttribute("required", "");
    await expect(page.getByLabel("Month", { exact: true })).toHaveAttribute("name", "MERGE5[month]");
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
    await page.goto("/start");
    await expect(page.getByRole("button", { name: "Next" })).toHaveCount(0);
    await page.getByLabel("Or in your own words").fill("My cousins from Berlin");
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
  });
});

test.describe("city picker", () => {
  test("the city comes from a list, not free text", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "or describe it in your own words" }).click();
    await page.getByRole("button", { name: "City: Zurich" }).click();
    const list = page.getByRole("listbox", { name: "Choose a city" });
    await expect(list).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(1);
    await list.getByRole("option", { name: "Barcelona" }).click();
    await expect(list).toBeHidden();

    await page.getByLabel("What do you feel like doing?").fill("Tapas and a rooftop bar");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByText(/· Barcelona/)).toBeVisible();
  });
});
