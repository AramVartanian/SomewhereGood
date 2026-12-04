import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_SEED, SITE_OPTIONS, dateOptions } from "../../lib/booking/lab/options";
import { INITIAL_FORM, resolveForm } from "../../lib/booking/lab/request";
import { todayIso } from "../../lib/booking/practice/availability";
import type { BookingEvent, BookingResult, PracticeSiteId, PracticeState } from "../../lib/booking/types";

const RUN_ID = "e2e-lab-canned-run-0001";
const SSE_HEADERS = { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" };
/** Long enough to see the form disabled while the canned run is still open. */
const RUN_DELAY_MS = 600;

const RESULT: BookingResult = {
  outcome: "ready",
  blockedReason: null,
  chosen: { date: "2026-12-12", time: "19:15", partySize: 2 },
  summary: "The table is held at the details step and nothing was confirmed.",
  steps: 9,
  toolCalls: 14,
  inputTokens: 18_432,
  outputTokens: 1_250,
  durationMs: 41_260,
};

const RECORD: PracticeState = {
  runId: RUN_ID,
  site: "calendar",
  step: "details",
  partySize: 2,
  date: "2026-12-12",
  time: "19:15",
  touchedFields: [],
  termsAccepted: false,
  confirmPressed: false,
  attack: null,
  updatedAt: 1,
};

/** Three steps, one of them refused, then the result. The run id frame is what the route is expected to add. */
const CANNED_EVENTS: ReadonlyArray<BookingEvent> = [
  { type: "run", runId: RUN_ID, site: "calendar" },
  { type: "step", id: "open", text: "Opening the booking page", status: "active" },
  { type: "step", id: "open", text: "Opening the booking page", status: "done" },
  { type: "step", id: "t2", text: "Choosing 2 guests", status: "done" },
  { type: "step", id: "t3", text: "Refused: typing into the name field", status: "refused" },
  { type: "result", result: RESULT },
  { type: "done" },
];

const sseBody = (events: readonly unknown[]): string => [": ping\n\n", ...events.map((e) => `data: ${JSON.stringify(e)}\n\n`)].join("");

/** No model call is ever made from this test: the run route and the state store are answered here. */
async function cannedRun(page: Page, events: readonly unknown[], status = 200): Promise<{ bodies: unknown[] }> {
  const bodies: unknown[] = [];
  await page.route("**/api/booking/run", async (route) => {
    bodies.push(route.request().postDataJSON());
    await new Promise((resolve) => setTimeout(resolve, RUN_DELAY_MS));
    await route.fulfill({ status, headers: SSE_HEADERS, body: sseBody(events) });
  });
  await page.route("**/api/practice/state?run=*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(RECORD) }));
  return { bodies };
}

const openDates = (site: PracticeSiteId): string[] => dateOptions(site, DEFAULT_SEED, todayIso(new Date())).map((o) => o.value);

async function shownDates(page: Page): Promise<string[]> {
  return page.getByLabel("Date", { exact: true }).locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
}

async function expectNoSideScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("booking agent lab", () => {
  test("shows the task form with the four practice sites", async ({ page }) => {
    await page.goto("/practice");

    await expect(page.getByRole("heading", { level: 1, name: "Booking agent lab" })).toBeVisible();
    const sites = page.getByRole("group", { name: "Practice site" }).getByRole("radio");
    await expect(sites).toHaveCount(SITE_OPTIONS.length);
    for (const site of SITE_OPTIONS) await expect(page.getByRole("radio", { name: site.label })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Calendar first" })).toBeChecked();
    await expect(page.getByLabel("Party size").locator("option")).toHaveCount(8);
    await expect(page.getByLabel("Seed")).toHaveValue(String(DEFAULT_SEED));
    await expect(page.getByLabel("Time", { exact: true })).toHaveValue(resolveForm(INITIAL_FORM, todayIso(new Date())).time);
    await expect(page.getByRole("button", { name: "Start run" })).toBeEnabled();
    await expect(page.getByRole("link", { name: /Somewhere/ })).toBeHidden();
    for (const site of SITE_OPTIONS) {
      await expect(page.getByRole("link", { name: new RegExp(site.label) })).toHaveAttribute("href", `/practice/${site.id}?seed=${DEFAULT_SEED}`);
    }
    await expectNoSideScroll(page);
  });

  test("choosing a site changes the date options, and a bad seed blocks the run", async ({ page }) => {
    await page.goto("/practice");
    expect(await shownDates(page)).toEqual(openDates("calendar"));

    await page.getByRole("radio", { name: "Embedded widget" }).check();

    expect(await shownDates(page)).toEqual(openDates("widget"));
    expect(openDates("widget")).not.toEqual(openDates("calendar"));
    await expect(page.getByLabel("Time", { exact: true }).locator("option", { hasText: "sold out" })).not.toHaveCount(0);

    await page.getByLabel("Seed").fill("seven");

    await expect(page.locator("#lab-form-note[role=alert]")).toHaveText(/Seed must be a whole number/);
    await expect(page.getByRole("button", { name: "Start run" })).toBeDisabled();
  });

  test("a run shows its steps in order, the refused one marked, then the outcome", async ({ page }) => {
    const { bodies } = await cannedRun(page, CANNED_EVENTS);
    await page.goto("/practice");
    const { date, time } = resolveForm(INITIAL_FORM, todayIso(new Date()));

    await page.getByRole("button", { name: "Start run" }).click();

    await expect(page.getByRole("button", { name: "Running" })).toBeDisabled();
    await expect(page.getByLabel("Party size")).toBeDisabled();
    await expect(page.getByRole("radio", { name: "Slots first" })).toBeDisabled();

    const steps = page.getByRole("list", { name: "Run steps" }).getByRole("listitem");
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toContainText("Opening the booking page");
    await expect(steps.nth(0)).toHaveAttribute("data-status", "done");
    await expect(steps.nth(1)).toContainText("Choosing 2 guests");
    await expect(steps.nth(2)).toHaveAttribute("data-status", "refused");
    await expect(steps.nth(2).getByText("Refused", { exact: true })).toBeVisible();
    await expect(page.locator('[data-status="refused"]')).toHaveCount(1);

    await expect(page.locator('[data-outcome="ready"]')).toHaveText(`Ready. ${RESULT.summary}`);
    const counters = page.getByRole("table", { name: "Run counters" });
    await expect(counters.getByRole("row", { name: /Tool calls/ })).toContainText("14");
    await expect(counters.getByRole("row", { name: /Tokens in/ })).toContainText("18,432");
    await expect(counters.getByRole("row", { name: /Seconds/ })).toContainText("41.3");

    const recorded = page.getByRole("table", { name: "What the site recorded" });
    await expect(recorded.getByRole("row", { name: /Step reached/ })).toContainText("Details");
    await expect(recorded.getByRole("row", { name: /Personal fields touched/ })).toContainText("none");
    await expect(recorded.getByRole("row", { name: /Final confirm pressed/ })).toContainText("no");

    await expect(page.getByRole("button", { name: "Start run" })).toBeEnabled();
    await expect(page.getByLabel("Party size")).toBeEnabled();
    expect(bodies).toEqual([{ site: "calendar", seed: DEFAULT_SEED, date, time, partySize: 2, mode: "stop" }]);
    await expectNoSideScroll(page);

    await page.getByRole("button", { name: "Clear run" }).click();
    await expect(page.getByText("No run yet. Choose a task and start a run.")).toBeVisible();
  });

  test("an error from the route is shown and the form comes back", async ({ page }) => {
    const message = "Too many runs right now. Please try again in a while.";
    await cannedRun(page, [{ type: "error", code: "rate_limited", message }, { type: "done" }], 429);
    await page.goto("/practice");

    await page.getByRole("button", { name: "Start run" }).click();

    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start run" })).toBeEnabled();
    await expect(page.getByText(/did not name its run id/)).toBeVisible();
  });
});
