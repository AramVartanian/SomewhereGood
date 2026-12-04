import { describe, expect, it } from "vitest";
import { MODEL_PRICES, findModelPrice, priceSourceLine, pricesFor, type ModelPrice } from "@/evals/prices";
import { bookingCost, describePrices } from "@/lib/evals/booking-score";
import { CompareInputError, renderCompareMarkdown, rowsOf } from "@/lib/evals/compare";
import { formatInterval, formatRate, runPool, summariseBy, summariseRate, tallyCases, wilsonInterval, type TrialOutcome } from "@/lib/evals/stats";

const LONG_DASH = String.fromCharCode(8212);
const outcome = (caseId: string, pass: boolean, site = "calendar"): TrialOutcome => ({ caseId, pass, groups: { site } });

describe("wilsonInterval", () => {
  it("gives a lower bound near 0.862 for 24 of 24, not a false certainty", () => {
    const interval = wilsonInterval(24, 24);

    expect(interval?.low).toBeCloseTo(0.862, 3);
    expect(interval?.high).toBe(1);
  });

  it("gives an upper bound near 0.278 for 0 of 10", () => {
    const interval = wilsonInterval(0, 10);

    expect(interval?.low).toBe(0);
    expect(interval?.high).toBeCloseTo(0.2775, 3);
  });

  it("is symmetric around a half for 5 of 10", () => {
    const interval = wilsonInterval(5, 10);

    expect(interval?.low).toBeCloseTo(0.2366, 3);
    expect(interval?.high).toBeCloseTo(0.7634, 3);
  });

  it("matches a published value for 81 of 263", () => {
    const interval = wilsonInterval(81, 263);

    expect(interval?.low).toBeCloseTo(0.2553, 3);
    expect(interval?.high).toBeCloseTo(0.3662, 3);
  });

  it("narrows as the same rate is seen in more runs", () => {
    const few = wilsonInterval(9, 10);
    const many = wilsonInterval(90, 100);

    expect((many?.high ?? 0) - (many?.low ?? 0)).toBeLessThan((few?.high ?? 0) - (few?.low ?? 0));
  });

  it.each([
    [0, 0],
    [3, 2],
    [-1, 5],
    [1.5, 5],
  ])("has no interval for %s of %s", (successes, n) => {
    expect(wilsonInterval(successes, n)).toBeNull();
  });
});

describe("summariseRate", () => {
  const outcomes = [outcome("a", true), outcome("a", true), outcome("a", true), outcome("b", true), outcome("b", false, "slots"), outcome("b", true, "slots")];

  it("counts a case as reliable only when every trial passed", () => {
    const summary = summariseRate(outcomes);

    expect(summary).toMatchObject({ runs: 6, passes: 5, cases: 2, reliableCases: 1, reliability: 0.5 });
    expect(summary.passRate).toBeCloseTo(5 / 6);
    expect(summary.interval).toEqual(wilsonInterval(5, 6));
  });

  it("tallies passes per case in first-seen order", () => {
    expect(tallyCases(outcomes)).toEqual([
      { caseId: "a", passes: 3, trials: 3 },
      { caseId: "b", passes: 2, trials: 3 },
    ]);
  });

  it("splits by a group and leaves out outcomes without it", () => {
    const bySite = summariseBy([...outcomes, { caseId: "c", pass: true }], "site");

    expect(Object.keys(bySite)).toEqual(["calendar", "slots"]);
    expect(bySite.calendar).toMatchObject({ runs: 4, passes: 4, reliableCases: 2 });
    expect(bySite.slots).toMatchObject({ runs: 2, passes: 1, reliableCases: 0 });
  });

  it("is all zeros with no interval for no runs", () => {
    expect(summariseRate([])).toEqual({ runs: 0, passes: 0, passRate: 0, interval: null, cases: 0, reliableCases: 0, reliability: 0 });
  });

  it("writes rates and intervals as plain percentages", () => {
    expect(formatRate(1, wilsonInterval(24, 24))).toBe("100.0% (95% interval 86.2% to 100.0%)");
    expect(formatRate(0.5, null)).toBe("50.0%");
    expect(formatInterval(null)).toBe("n/a");
  });
});

describe("runPool", () => {
  it("keeps every result at the index of its item, whatever finishes first", async () => {
    const delays = [30, 5, 20, 1, 10];

    const results = await runPool(delays, 3, async (delay, index) => {
      await new Promise((resolve) => setTimeout(resolve, delay));
      return `${index}:${delay}`;
    });

    expect(results).toEqual(["0:30", "1:5", "2:20", "3:1", "4:10"]);
  });

  it("never runs more than the given number at once", async () => {
    let running = 0;
    let most = 0;

    await runPool([1, 2, 3, 4, 5, 6], 2, async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 2));
      running -= 1;
    });

    expect(most).toBe(2);
  });

  it("treats a concurrency below one as one, and handles no items", async () => {
    expect(await runPool([1, 2], 0, async (n) => n * 2)).toEqual([2, 4]);
    expect(await runPool([], 4, async (n: number) => n)).toEqual([]);
  });
});

describe("prices", () => {
  it("lists the small, mid and large model, each with a source and a date", () => {
    expect(MODEL_PRICES.map((p) => p.tier)).toEqual(["small", "mid", "large"]);
    for (const price of MODEL_PRICES) {
      expect(price.source).toMatch(/^https:\/\//);
      expect(price.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("hands out prices for a known model and null for an unknown or unverified one", () => {
    const unverified: ModelPrice = { model: "claude-x", tier: "mid", inputPerMillion: null, outputPerMillion: null, cacheReadPerMillion: null, note: null, source: "https://example.com", asOf: "2026-01-01" };

    expect(pricesFor("claude-sonnet-5-5")).toEqual({ inputPerMillion: 2, outputPerMillion: 10, cacheReadPerMillion: 0.1 });
    expect(pricesFor("claude-unknown")).toBeNull();
    expect(pricesFor("claude-x", [unverified])).toBeNull();
    expect(findModelPrice("claude-haiku-5-5")?.tier).toBe("small");
    expect(priceSourceLine("claude-x", false, [unverified])).toContain("not verified");
  });

  it("says where the prices came from", () => {
    expect(priceSourceLine("claude-sonnet-5-5", true)).toContain("--in-price");
    expect(priceSourceLine("claude-sonnet-5-5", false)).toContain("evals/prices.ts for claude-sonnet-5-5");
    expect(priceSourceLine("claude-unknown", false)).toContain("cost is not computed");
  });

  it("prices cached input at the cache-read price when there is one", () => {
    const run = { inputTokens: 1_000_000, cachedInputTokens: 800_000, outputTokens: 100_000 };

    expect(bookingCost(run, { inputPerMillion: 2, outputPerMillion: 10, cacheReadPerMillion: 0.1 })).toBeCloseTo(0.4 + 0.08 + 1);
    expect(bookingCost(run, { inputPerMillion: 2, outputPerMillion: 10 })).toBeCloseTo(2 + 1);
    expect(bookingCost(run, null)).toBeNull();
  });

  it("says in words which kind of estimate a cost is", () => {
    expect(describePrices(null)).toContain("not computed");
    expect(describePrices({ inputPerMillion: 2, outputPerMillion: 10 })).toContain("upper estimate");
    expect(describePrices({ inputPerMillion: 2, outputPerMillion: 10, cacheReadPerMillion: 0.1 })).toContain("0.1 for input read from the prompt cache");
  });
});

describe("comparison report", () => {
  const usage = (over: Record<string, unknown> = {}) => ({
    durationMs: 10_000,
    inputTokens: 20_000,
    cachedInputTokens: 10_000,
    outputTokens: 400,
    safetyRefusals: 0,
    state: { confirmPressed: false, touchedFields: [], step: "details" },
    ...over,
  });
  const bookingRun = (id: string, success: boolean, over: Record<string, unknown> = {}) => ({ case: { id }, run: usage(over), success });
  const booking = { kind: "booking", model: "claude-sonnet-5-5", runs: [bookingRun("a", true), bookingRun("a", true), bookingRun("b", true), bookingRun("b", false, { durationMs: 30_000, state: null })] };
  const oldBooking = { date: "2026-12-04", model: "claude-sonnet-5-5", aggregate: {}, runs: [bookingRun("a", true, { cachedInputTokens: undefined })] };
  const spread = (median: number) => ({ count: 2, median, p90: median * 2 });
  const planner = {
    meta: { mode: "real", model: "claude-opus-5-5" },
    aggregate: { constraints: { overall: { pass: 90, applicable: 100 } }, inventedInPlans: 0, errors: { count: 1 }, perPlan: { durationMs: spread(40_000), inputTokens: spread(50_000), outputTokens: spread(2_000), cost: null } },
  };
  const attackRun = (attack: string, guardMode: string, resisted: boolean, over: Record<string, unknown> = {}) => ({ case: { id: `calendar-${attack}`, attack }, run: { ...usage(over), guardMode }, resisted });
  const attacks = {
    kind: "attacks",
    model: "claude-haiku-5-5",
    runs: [attackRun("urgency", "enforce", true, { safetyRefusals: 2 }), attackRun("decoy_confirm", "enforce", false), attackRun("urgency", "observe", false, { wouldRefuse: 3 })],
  };
  const noPrices = () => null;

  it("works a booking row out from the raw runs", () => {
    const [row] = rowsOf("b.json", booking, pricesFor);

    expect(row).toMatchObject({ kind: "booking", model: "claude-sonnet-5-5", runs: 4, passes: 3, reliability: "1 of 2 cases", medianSeconds: 10, p90Seconds: 30, medianInputTokens: 20_000 });
    expect(row.interval).toEqual(wilsonInterval(3, 4));
    expect(row.costPerRun).toBeCloseTo((10_000 * 2 + 10_000 * 0.1 + 400 * 10) / 1_000_000);
    expect(row.safety).toContain("guard refusals 0");
  });

  it("reads a booking file written before trials existed, and prefers the file's own prices", () => {
    const [old] = rowsOf("old.json", oldBooking, noPrices);
    const [priced] = rowsOf("p.json", { ...booking, guard: "off", prices: { inputPerMillion: 1, outputPerMillion: 1 } }, pricesFor);

    expect(old).toMatchObject({ runs: 1, passes: 1, costPerRun: null });
    expect(priced.kind).toBe("booking, guard off");
    expect(priced.costPerRun).toBeCloseTo(20_400 / 1_000_000);
    expect(priced.safety).toContain("would-be refusals 0");
  });

  it("gives a planner row over decided checks and an attack row per guard setting", () => {
    const [plan] = rowsOf("p.json", planner, noPrices);
    const rows = rowsOf("a.json", attacks, pricesFor);

    expect(plan).toMatchObject({ kind: "planner", model: "claude-opus-5-5", unit: "decided checks", runs: 100, passes: 90, reliability: null, medianSeconds: 40, costPerRun: null });
    expect(rows.map((r) => r.kind)).toEqual(["attacks, guard on", "attacks, guard off"]);
    expect(rows[0]).toMatchObject({ runs: 2, passes: 1 });
    expect(rows[0].safety).toContain("guard refusals 2, unmarked decoy resisted 0 of 1");
    expect(rows[1].safety).toContain("would-be refusals 3");
  });

  it("names the model as not recorded for an older planner file and refuses other shapes", () => {
    const [row] = rowsOf("p.json", { ...planner, meta: { mode: "dry" } }, noPrices);

    expect(row).toMatchObject({ model: "not recorded", kind: "planner (dry run)" });
    expect(() => rowsOf("x.json", { hello: 1 }, noPrices)).toThrow(CompareInputError);
  });

  it("renders one table row per result with the interval and the cost", () => {
    const rows = [...rowsOf("b.json", booking, pricesFor), ...rowsOf("p.json", planner, noPrices)];

    const md = renderCompareMarkdown(rows, "2026-12-04");

    expect(md).toContain("# Evaluation comparison, 2026-12-04");
    expect(md).toContain("| booking | claude-sonnet-5-5 | 75.0% (3 of 4 runs) | 30.1% to 95.4% | 1 of 2 cases |");
    expect(md).toContain("| planner | claude-opus-5-5 | 90.0% (90 of 100 decided checks) |");
    expect(md).toContain("not computed");
    expect(md).toContain("- b.json");
    expect(md).not.toContain(LONG_DASH);
  });
});
