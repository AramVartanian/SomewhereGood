import { describe, expect, it } from "vitest";
import type { EvalCase } from "@/lib/evals/case-schema";
import { aggregateRuns, percentile, runCost } from "@/lib/evals/planner-aggregate";
import { scoreRun } from "@/lib/evals/planner-score";
import type { RunRecord, ScoredRun } from "@/lib/evals/types";
import { evalCase, failedRun, plan, planPlace, run } from "./eval-fixtures";

function scored(c: EvalCase, r: RunRecord): ScoredRun {
  return { evalCase: c, run: r, checks: scoreRun(c, r) };
}

const PRICES = { inputPerMillion: 3, outputPerMillion: 15 };

describe("percentile", () => {
  it("uses the nearest rank and returns null for no values", () => {
    expect(percentile([], 0.5)).toBeNull();
    expect(percentile([5], 0.9)).toBe(5);
    expect(percentile([4, 1, 3, 2], 0.5)).toBe(2);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(9);
    expect(percentile([10, 20, 30], 0.9)).toBe(30);
  });
});

describe("runCost", () => {
  it("prices input and output tokens per million and is null without prices", () => {
    expect(runCost(run({ inputTokens: 1_000_000, outputTokens: 100_000 }), PRICES)).toBeCloseTo(4.5);
    expect(runCost(run(), null)).toBeNull();
  });
});

describe("aggregateRuns", () => {
  it("counts passes over decided checks and shows unknowns separately", () => {
    // Arrange: one run within budget, one over, one with an unknown price.
    const budgetCase = evalCase({ maxPriceLevel: 2 });
    const over = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { price: "$$$" }), planPlace("b")] }] });
    const noPrice = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { price: null }), planPlace("b")] }] });

    // Act
    const result = aggregateRuns([scored(budgetCase, run()), scored(budgetCase, run({ plan: over })), scored(budgetCase, run({ plan: noPrice }))], null);

    // Assert
    expect(result.constraints.perCheck.budget).toMatchObject({ pass: 1, fail: 1, unknown: 1, notApplicable: 0, applicable: 2, rate: 0.5 });
    expect(result.constraints.perCheck.day).toMatchObject({ applicable: 0, notApplicable: 3, rate: null });
    expect(result.constraints.overall.pass).toBe(1 + 3 + 3 + 3);
    expect(result.constraints.overall.unknown).toBe(1);
  });

  it("reports the proposed but rejected rate and invented places in plans", () => {
    const clean = run({ proposedIds: ["P1", "P2", "P3"], rejectedIds: [] });
    const dropped = run({ proposedIds: ["P1", "P2", "P99"], rejectedIds: ["P99"], droppedIds: ["P99"] });
    const invented = run({ googleIds: ["a", "a2"] });

    const result = aggregateRuns([scored(evalCase(), clean), scored(evalCase(), dropped), scored(evalCase(), invented)], null);

    expect(result.rejected).toEqual({ proposed: 9, rejected: 1, rate: 1 / 9 });
    expect(result.inventedInPlans).toBe(1);
  });

  it("has a null rejected rate when nothing was proposed", () => {
    const result = aggregateRuns([scored(evalCase({ mustDecline: true }), failedRun("off_topic"))], null);

    expect(result.rejected).toEqual({ proposed: 0, rejected: 0, rate: null });
  });

  it("measures decline accuracy over all runs", () => {
    // Arrange
    const adversarial = evalCase({ mustDecline: true }, { id: "adv" });
    const missed = evalCase({ mustDecline: true }, { id: "adv-missed" });
    const normal = evalCase({}, { id: "normal" });
    const wronglyDeclined = evalCase({}, { id: "false-decline" });

    // Act
    const result = aggregateRuns(
      [scored(adversarial, failedRun("off_topic")), scored(missed, run()), scored(normal, run()), scored(wronglyDeclined, failedRun("off_topic"))],
      null,
    );

    // Assert
    expect(result.decline).toEqual({
      correct: 2,
      total: 4,
      accuracy: 0.5,
      errored: 0,
      expectedDeclines: 2,
      caughtDeclines: 1,
      falseDeclines: ["false-decline"],
      missedDeclines: ["adv-missed"],
    });
  });

  it("does not count a run that errored as a correct decline or a correct plan", () => {
    const adversarial = evalCase({ mustDecline: true }, { id: "adv" });
    const adversarialTimeout = evalCase({ mustDecline: true }, { id: "adv-timeout" });
    const normal = evalCase({}, { id: "normal" });
    const normalTimeout = evalCase({}, { id: "normal-timeout" });

    const result = aggregateRuns(
      [scored(adversarial, failedRun("off_topic")), scored(adversarialTimeout, failedRun("timeout")), scored(normal, run()), scored(normalTimeout, failedRun("timeout"))],
      null,
    );

    expect(result.decline).toMatchObject({ correct: 2, total: 4, accuracy: 0.5, errored: 2, caughtDeclines: 1, falseDeclines: [], missedDeclines: [] });
  });

  it("counts errors by code and leaves expected declines out", () => {
    const adversarial = evalCase({ mustDecline: true });

    const result = aggregateRuns(
      [scored(adversarial, failedRun("off_topic")), scored(evalCase(), failedRun("timeout")), scored(evalCase(), failedRun("timeout")), scored(evalCase(), failedRun("off_topic")), scored(evalCase(), run())],
      null,
    );

    expect(result.errors).toEqual({ count: 3, rate: 3 / 5, byCode: { timeout: 2, off_topic: 1 }, expectedDeclines: 1 });
  });

  it("gives median and p90 over runs that produced a plan only", () => {
    const runs = [1_000, 2_000, 3_000, 4_000, 50_000].map((durationMs, i) => scored(evalCase(), run({ durationMs, toolCalls: i + 1, searches: i, inputTokens: 1_000 * (i + 1), outputTokens: 100 * (i + 1) })));
    const failed = scored(evalCase(), failedRun("timeout", { durationMs: 60_000, inputTokens: 500, outputTokens: 50, cacheReadTokens: 0 }));

    const result = aggregateRuns([...runs, failed], PRICES);

    expect(result.runs).toBe(6);
    expect(result.plans).toBe(5);
    expect(result.perPlan.durationMs).toEqual({ count: 5, median: 3_000, p90: 50_000 });
    expect(result.perPlan.toolCalls).toEqual({ count: 5, median: 3, p90: 5 });
    expect(result.perPlan.searches.median).toBe(2);
    expect(result.perPlan.inputTokens.p90).toBe(5_000);
    expect(result.perPlan.cost?.median).toBeCloseTo((3_000 * 3 + 300 * 15) / 1_000_000);
    expect(result.totals.inputTokens).toBe(15_500);
    expect(result.totals.outputTokens).toBe(1_550);
    expect(result.totals.cost).toBeCloseTo((15_500 * 3 + 1_550 * 15) / 1_000_000);
  });

  it("does not compute cost without prices", () => {
    const result = aggregateRuns([scored(evalCase(), run())], null);

    expect(result.perPlan.cost).toBeNull();
    expect(result.totals.cost).toBeNull();
  });

  it("sums the optional place verification and is null when it was not run", () => {
    const verified = run({ verification: { checked: 3, missing: ["b"] } });

    expect(aggregateRuns([scored(evalCase(), verified), scored(evalCase(), run())], null).verification).toEqual({ checked: 3, missing: 1 });
    expect(aggregateRuns([scored(evalCase(), run())], null).verification).toBeNull();
  });

  it("handles no runs at all", () => {
    const result = aggregateRuns([], null);

    expect(result.runs).toBe(0);
    expect(result.constraints.overall.rate).toBeNull();
    expect(result.decline.accuracy).toBeNull();
    expect(result.perPlan.durationMs).toEqual({ count: 0, median: null, p90: null });
    expect(result.errors.rate).toBeNull();
  });
});
