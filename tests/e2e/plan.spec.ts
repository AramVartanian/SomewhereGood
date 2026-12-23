import { expect, test, type Page } from "@playwright/test";

/** Every plan has an address of its own, without the request in it. */
const PLAN_ADDRESS = /\/plan\/[0-9a-f-]{36}$/;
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

async function storedRequest(page: Page): Promise<string | null> {
  const stored = await page.evaluate(() => sessionStorage.getItem("sg:plan-request"));
  return new URLSearchParams(stored ?? "").get("q");
}

async function expectNoSidewaysScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBe(clientWidth);
}

test.describe("landing", () => {
  test("shows one bar to describe the night, in a city, and nothing else", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Plan your night out.");
    await expect(page.getByLabel("Describe your night out")).toBeVisible();
    await expect(page.getByRole("button", { name: "City: New York" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Or answer a few questions" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Somewhere Good, home" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/AramVartanian/SomewhereGood");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /LinkedIn/ })).toBeVisible();
    await expect(page.getByText(/personal plan|concierge|our team|Ideas to start from|Free\. Takes/i)).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  });

  test("the answer can be rated with a thumb up or down, without a question", async ({ page }, testInfo) => {
    await page.goto("/");
    await page.getByLabel("Describe your night out").fill("Sushi then cocktails");
    await page.getByLabel("Describe your night out").press("Enter");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    // On a phone the answers sit in the chat bar, which opens first.
    if (testInfo.project.name === "mobile") await page.getByRole("button", { name: "Show chat and ideas" }).click();
    const up = page.getByRole("button", { name: "Good answer" });
    const down = page.getByRole("button", { name: "Bad answer" });
    await expect(page.getByText("Was this helpful?")).toHaveCount(0);
    await up.click();
    await expect(up).toHaveAttribute("aria-pressed", "true");
    await down.click();
    await expect(down).toHaveAttribute("aria-pressed", "true");
    await expect(up).toHaveAttribute("aria-pressed", "false");
  });

  test("the questions open on the start page itself, and Back closes them", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Or answer a few questions" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
    await expect(page.getByText("Step 1 of 8")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByLabel("Describe your night out")).toBeVisible();
  });

  test("the bar plans from what was typed", async ({ page }) => {
    await page.goto("/");
    const text = page.getByLabel("Describe your night out");
    const planIt = page.getByRole("button", { name: "Plan it" });
    await expect(planIt).toBeDisabled();
    await text.fill("Sushi then cocktails");
    await expectNoSidewaysScroll(page);
    await text.press("Enter");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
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
    await expect(page).toHaveURL(PLAN_ADDRESS);
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();
    await expect(page.getByText("You asked", { exact: false })).toHaveCount(0);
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
    await expect(page).toHaveURL(PLAN_ADDRESS);
    await expect(page.getByRole("heading", { name: PLAN_HEADING })).toBeVisible();
    expect(await storedRequest(page)).toBe("Parents.");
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
    await expect(page).toHaveURL(PLAN_ADDRESS);
    expect(await storedRequest(page)).toBe("Friends. When: Tonight.");
  });

  test("the last question has no skip and keeps what was typed", async ({ page }) => {
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByRole("heading", { name: "Tell us a bit more" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip" })).toHaveCount(0);
    await page.getByLabel("Anything else").fill("Sushi near the lake");
    await page.getByRole("button", { name: "Make my plan" }).click();
    await expect(page).toHaveURL(PLAN_ADDRESS);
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
    await page.goto("/start");
    await expect(page.getByRole("heading", { name: "Who's coming?" })).toBeVisible();
    await page.getByRole("link", { name: "Back" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByLabel("Describe your night out")).toBeVisible();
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
    await expect(page).toHaveURL(PLAN_ADDRESS);
  });

  test("the footer never floats above the bottom edge of the screen on a short step", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "the pinned action bar changes the phone layout");
    await page.goto("/start");
    await page.getByRole("button", { name: "Friends" }).click();
    await expect(page.getByRole("heading", { name: "How many of you?" })).toBeVisible();
    const footer = (await page.getByRole("contentinfo").boundingBox())!;
    const viewportHeight = page.viewportSize()?.height ?? 0;
    // The footer starts at or below the fold: no empty band under it.
    expect(footer.y + footer.height).toBeGreaterThanOrEqual(viewportHeight - 1);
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
    await page.getByLabel("Describe your night out").fill("Sushi then cocktails by the lake");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByRole("region", { name: "Planning for" }).getByText("“Sushi then cocktails by the lake”")).toBeVisible();
  });

  test("a reload keeps the plan request without it being in the URL", async ({ page }) => {
    await page.goto("/start");
    await completeFlow(page);
    await expect(page).toHaveURL(PLAN_ADDRESS);
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
  });

  test("refining in chat updates the plan, marks new places and keeps versions", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();

    await page.getByRole("button", { name: "Save Fixture Sushi to Your places" }).click();
    await expect(page.getByRole("button", { name: "Remove Fixture Sushi from Your places" })).toHaveAttribute("aria-pressed", "true");

    const composer = page.getByLabel("Change the plan");
    await composer.fill("Make it cheaper");
    await composer.press("Enter");

    await expect(page.getByRole("heading", { name: "A cheaper take on your night" })).toBeVisible();
    await expect(page.getByText("New", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Version 2 of 2" }).click();
    await page.getByRole("list", { name: "Plan versions" }).getByRole("button", { name: PLAN_HEADING }).click();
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

test.describe("the agent's work log", () => {
  test("the finished plan keeps the steps of its run and offers no personal plan", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const log = page.locator("details", { hasText: "What the agent did" });
    await expect(log.locator("summary")).toContainText("1 search");
    await log.locator("summary").click();
    await expect(log.getByRole("listitem")).toHaveText([
      "Cooking up the chicest girls' night in town",
      "Sniping the nicest sushi counter in town",
      "Weighing up 2 spots on rating, price and distance",
      "Putting the finishing touches on your plan",
    ]);
    await expect(page.getByText(/checked against what Google returned/)).toBeVisible();
    await page.reload();
    await expect(log.locator("summary")).toContainText("4 steps, 1 search");
    await expect(page.getByRole("link", { name: /Dive deeper/ })).toHaveCount(0);
  });

  test("the thinking screen says its lines are real steps", async ({ page }) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("region", { name: "What the agent is doing" })).toBeVisible();
  });
});

test.describe("tappable planning", () => {
  test("several answers and typed words go out in one update", async ({ page }, testInfo) => {
    await page.goto("/plan?q=Sushi%20then%20cocktails&loc=Zurich");
    await expect(page.getByRole("heading", { name: "A classy sushi dinner and drinks" })).toBeVisible();
    const ideas = page.getByRole("button", { name: "Show chat and ideas" });
    if (testInfo.project.name === "mobile") await ideas.click();
    await expect(page.getByText("What music do you want later?")).toBeVisible();
    const charts = page.getByRole("button", { name: "Charts", exact: true });
    const before = await charts.boundingBox();
    await page.getByRole("button", { name: "House/Techno" }).click();
    // The other choices stay under the finger.
    expect((await charts.boundingBox())?.y).toBe(before?.y);
    await charts.click();
    await page.getByRole("button", { name: "Make it cheaper", exact: true }).click();
    await expect(page.getByRole("button", { name: "House/Techno", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Charts", exact: true }).click();
    if (testInfo.project.name === "mobile") await page.getByRole("button", { name: "Hide chat" }).click();
    const picked = page.getByRole("list", { name: "Picked changes" });
    await expect(picked.getByRole("listitem")).toHaveText(["House/Techno", "Make it cheaper"]);
    await page.getByLabel("Change the plan").fill("We are 8 now");
    const sent = page.waitForRequest((r) => r.url().endsWith("/api/plan") && r.method() === "POST");
    await page.getByRole("button", { name: "Update plan" }).click();
    const body = (await sent).postDataJSON();
    expect(body.request).toContain("House/Techno");
    expect(body.request).toContain("Make it cheaper");
    expect(body.request).toContain("We are 8 now");
    expect(body.request).not.toContain("Charts");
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

test.describe("city chooser", () => {
  const openChooser = async (page: Page) => {
    await page.getByRole("button", { name: /^City:/ }).click();
    return page.getByRole("dialog", { name: "Choose a city" });
  };
  const suggest = (page: Page, cities: { location: string; name: string; detail: string }[]) =>
    page.route("**/api/cities", (route) => route.fulfill({ json: { cities } }));

  test("a city is chosen by tapping, without typing", async ({ page }) => {
    await page.goto("/");
    const chooser = await openChooser(page);
    await expect(chooser.getByRole("option")).toHaveCount(21);
    await expect(chooser.getByRole("option", { name: "New York" })).toHaveAttribute("aria-selected", "true");
    await chooser.getByRole("option", { name: "Barcelona" }).click();
    await expect(chooser).toBeHidden();
    await expect(page.getByRole("button", { name: "City: Barcelona" })).toBeFocused();

    await page.getByLabel("Describe your night out").fill("Tapas and a rooftop bar");
    await page.getByRole("button", { name: "Plan it" }).click();
    await expect(page.getByText(/in Barcelona/)).toBeVisible();
  });

  test("the whole chooser fits on the screen", async ({ page }) => {
    await page.goto("/");
    const chooser = await openChooser(page);
    await expect(chooser).toBeInViewport({ ratio: 1 });
  });

  test("searching suggests other cities and tells same names apart", async ({ page }) => {
    await suggest(page, [
      { location: "paris", name: "Paris", detail: "France" },
      { location: "Paris, TX, USA", name: "Paris", detail: "TX, USA" },
    ]);
    await page.goto("/");
    const chooser = await openChooser(page);
    await chooser.getByLabel("Search any city").fill("Paris");
    await expect(chooser.getByRole("option")).toHaveCount(2);
    await expect(chooser.getByText("Google Maps")).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "City: Paris, TX, USA" })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("button", { name: "City: Paris, TX, USA" })).toBeVisible();
  });

  test("the highlighted city stays the same when suggestions arrive late", async ({ page }) => {
    await page.route("**/api/cities", async (route) => {
      const isLonger = route.request().postDataJSON().query === "Ber";
      if (isLonger) await new Promise((resolve) => setTimeout(resolve, 1_000));
      const bergen = { location: "Bergen, Norway", name: "Bergen", detail: "Norway" };
      const bergamo = { location: "Bergamo, Italy", name: "Bergamo", detail: "Italy" };
      await route.fulfill({ json: { cities: isLonger ? [bergamo, bergen] : [bergen] } });
    });
    await page.goto("/");
    const chooser = await openChooser(page);
    const search = chooser.getByLabel("Search any city");
    await search.fill("Be");
    await expect(chooser.getByRole("option", { name: "Bergen" })).toBeVisible();
    await search.fill("Ber");
    await page.keyboard.press("ArrowUp");
    await expect(chooser.getByRole("option", { name: "Bergamo" })).toBeVisible();
    await expect(chooser.getByRole("status")).toHaveText("4 cities");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "City: Bergen, Norway" })).toBeVisible();
  });

  test("an offered city is found by its name in another language", async ({ page }) => {
    await suggest(page, []);
    await page.goto("/");
    const chooser = await openChooser(page);
    await chooser.getByLabel("Search any city").fill("Mailand");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "City: Milan" })).toBeVisible();
  });

  test("a typed city still works when suggestions are down", async ({ page }) => {
    await page.route("**/api/cities", (route) => route.fulfill({ status: 502, json: { error: "down" } }));
    await page.goto("/");
    const chooser = await openChooser(page);
    await chooser.getByLabel("Search any city").fill("Porto");
    await chooser.getByRole("option", { name: 'Use "Porto"' }).click();
    await expect(page.getByRole("button", { name: "City: Porto" })).toBeVisible();
  });

  test("says when no city has that name", async ({ page }) => {
    await suggest(page, []);
    await page.goto("/");
    const chooser = await openChooser(page);
    await chooser.getByLabel("Search any city").fill("Qqqqq");
    await expect(chooser.getByText("No city with that name. Check the spelling.")).toBeVisible();
  });

  test("Escape and a tap outside close it and keep the city", async ({ page }) => {
    await page.goto("/");
    const chooser = await openChooser(page);
    await page.keyboard.press("Escape");
    await expect(chooser).toBeHidden();
    await openChooser(page);
    // The dimmed page above the sheet (phone) or around the window (desktop).
    await page.mouse.click(10, 80);
    await expect(chooser).toBeHidden();
    await expect(page.getByRole("button", { name: "City: New York" })).toBeVisible();
  });

  test("a link with a name that cannot be a city says so instead of planning for Zurich", async ({ page }) => {
    await page.goto("/plan?q=Tapas+and+a+rooftop+bar&loc=x");
    await expect(page.getByText("Could not find that city on the map.", { exact: false }).first()).toBeVisible();
  });
});
