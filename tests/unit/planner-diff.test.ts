import { describe, expect, it } from "vitest";
import type { EvalCase } from "@/lib/evals/case-schema";
import { aggregateRuns, reliabilityByCase, wilsonInterval } from "@/lib/evals/planner-aggregate";
import { diffResults, parseResultFile, renderDiff, type ResultFile } from "@/lib/evals/planner-diff";
import { scoreRun } from "@/lib/evals/planner-score";
import { firstFreeName, renderJson, renderMarkdown, reportBaseName, type ReportMeta } from "@/lib/evals/report";
import type { RunRecord, ScoredRun } from "@/lib/evals/types";
import { evalCase, failedRun, leg, NOW_ISO, plan, run } from "./eval-fixtures";

function scored(c: EvalCase, r: RunRecord): ScoredRun {
  return { evalCase: c, run: r, checks: scoreRun(c, r) };
}

const META: ReportMeta = { ranAt: "2026-12-04T10:00:00.000Z", nowIso: NOW_ISO, mode: "real", prices: null, model: "claude-test-1", trials: 2, label: "after" };

const travelCase = evalCase({ maxLegMinutes: 15 }, { id: "travel-case" });
const stopsCase = evalCase({ minStops: 2 }, { id: "stops-case" });
const farPlan = plan({ legs: [leg("a", "b", 17)] });

/** A result file as the harness writes it, read back the way the diff tool reads it. */
function file(runs: ScoredRun[], meta: ReportMeta = META): ResultFile {
  return parseResultFile(JSON.parse(renderJson(runs, aggregateRuns(runs, null), meta)));
}

describe("wilsonInterval", () => {
  it("gives the 95% interval and is null without decided checks", () => {
    expect(wilsonInterval(0, 0)).toBeNull();
    const fourOfSeven = wilsonInterval(4, 7);
    expect(fourOfSeven?.low).toBeCloseTo(0.25, 2);
    expect(fourOfSeven?.high).toBeCloseTo(0.84, 2);
    expect(wilsonInterval(5, 5)).toMatchObject({ high: 1 });
    expect(wilsonInterval(0, 5)).toMatchObject({ low: 0 });
  });
});

describe("reliabilityByCase", () => {
  it("counts a case as reliable only when no check failed in any trial", () => {
    // Arrange: the travel case fails in one of three trials; the stops case never fails.
    const runs = [
      scored(travelCase, run({ trial: 1 })),
      scored(travelCase, run({ trial: 2, plan: farPlan })),
      scored(travelCase, run({ trial: 3 })),
      scored(stopsCase, run({ trial: 1 })),
      scored(stopsCase, run({ trial: 2, plan: plan({ timeline: [] }) })),
    ];

    // Act
    const cases = reliabilityByCase(runs);

    // Assert
    expect(cases[0]).toMatchObject({ caseId: "travel-case", trials: 3, cleanTrials: 2, allPassed: false, failed: [{ check: "travel", trials: 1 }] });
    expect(cases[1]).toMatchObject({ caseId: "stops-case", trials: 2, cleanTrials: 2, allPassed: true, failed: [] });
    expect(aggregateRuns(runs, null).constraints.perCheck.travel).toMatchObject({ pass: 2, fail: 1, rate: 2 / 3 });
  });

  it("shows trials in the report without repeating the unchecked notes", () => {
    const noted = evalCase({ maxLegMinutes: 15, unchecked: ["group of 6"] }, { id: "travel-case" });
    const runs = [scored(noted, run({ trial: 1 })), scored(noted, run({ trial: 2, plan: farPlan }))];

    const markdown = renderMarkdown(runs, aggregateRuns(runs, null), META);

    expect(markdown).toContain("Trials per case: 2. Label: after.");
    expect(markdown).toContain("- travel-case, trial 2: travel: trip 1 takes 17 min (limit 15); 1 legs, longest 17 min");
    expect(markdown).toContain("| travel-case | 1 of 2 | NO | travel (1 of 2) | none |");
    expect(markdown.match(/- travel-case: group of 6/g)).toHaveLength(1);
  });
});

describe("report file names", () => {
  it("holds the date, the model and the label", () => {
    expect(reportBaseName(META)).toBe("planner-2026-12-04-claude-test-1-after");
    expect(reportBaseName({ ...META, label: null })).toBe("planner-2026-12-04-claude-test-1");
  });

  it("never reuses a name that is taken", () => {
    const taken = new Set(["planner-x", "planner-x-2"]);

    expect(firstFreeName("planner-y", (n) => taken.has(n))).toBe("planner-y");
    expect(firstFreeName("planner-x", (n) => taken.has(n))).toBe("planner-x-3");
  });
});

describe("diffResults", () => {
  const before = file(
    [
      scored(travelCase, run({ plan: farPlan, durationMs: 10_000, toolCalls: 4, inputTokens: 11_000, outputTokens: 1_200 })),
      scored(stopsCase, run({ durationMs: 8_000, toolCalls: 4, inputTokens: 10_000, outputTokens: 1_000 })),
      scored(evalCase({ day: "Sunday" }, { id: "day-case" }), run()),
      scored(evalCase({ minStops: 1 }, { id: "gone-case" }), run()),
    ],
    { ...META, trials: 1, label: "before" },
  );
  const after = file([
    scored(travelCase, run({ trial: 1, durationMs: 12_000, toolCalls: 5, inputTokens: 11_600, outputTokens: 1_300 })),
    scored(travelCase, run({ trial: 2, durationMs: 12_000, toolCalls: 5, inputTokens: 11_600, outputTokens: 1_300 })),
    scored(stopsCase, run({ trial: 1, durationMs: 9_000, toolCalls: 5, inputTokens: 10_400, outputTokens: 1_300 })),
    scored(stopsCase, failedRun("timeout", { trial: 2 })),
    scored(evalCase({ day: "Sunday" }, { id: "day-case" }), run({ trial: 1 })),
    scored(evalCase({ minStops: 1 }, { id: "new-case" }), run({ trial: 1 })),
  ]);
  const diff = diffResults(before, after);

  it("compares every check by rate and counts", () => {
    const travel = diff.checks.find((c) => c.check === "travel");
    const stops = diff.checks.find((c) => c.check === "stops");

    expect(travel).toMatchObject({ before: { pass: 0, decided: 1, rate: 0 }, after: { pass: 2, decided: 2, rate: 1 }, deltaPoints: 100 });
    expect(stops?.before).toMatchObject({ pass: 2, decided: 2 });
    expect(stops?.after).toMatchObject({ pass: 2, decided: 3 });
    expect(diff.checks.find((c) => c.check === "declined")?.deltaPoints).toBeNull();
  });

  it("says per case what changed, with the trials a check failed in", () => {
    const byId = Object.fromEntries(diff.cases.map((c) => [c.caseId, c]));

    expect(byId["travel-case"]).toMatchObject({ change: "fixed", before: ["travel (1 of 1)"], after: [] });
    expect(byId["stops-case"]).toMatchObject({ change: "regressed", before: [] });
    expect(byId["stops-case"].after).toContain("stops (1 of 2)");
    expect(byId["day-case"]).toMatchObject({ change: "same, failing", before: ["day (1 of 1)"], after: ["day (1 of 1)"] });
    expect(byId["gone-case"].change).toBe("only before");
    expect(byId["new-case"].change).toBe("only after");
    expect(diff.counts).toMatchObject({ fixed: 1, regressed: 1, "same, failing": 1, "same, passing": 0, "only before": 1, "only after": 1 });
  });

  it("gives the change in median duration, tool calls and tokens over runs with a plan", () => {
    const metric = (name: string) => diff.metrics.find((m) => m.name === name);

    expect(metric("duration")).toMatchObject({ before: 10_000, after: 12_000, delta: 2_000 });
    expect(metric("tool calls")).toMatchObject({ before: 4, after: 5, delta: 1 });
    expect(metric("input tokens")).toMatchObject({ before: 9_000, after: 10_400, delta: 1_400 });
    expect(metric("output tokens")?.delta).toBe(300);
  });

  it("renders Markdown tables for checks, cases and metrics", () => {
    const markdown = renderDiff(diff, before, after);

    expect(markdown).toContain("- Before: 2026-12-04, claude-test-1, before, 4 runs, 1 trial per case");
    expect(markdown).toContain("- After: 2026-12-04, claude-test-1, after, 6 runs, 2 trials per case");
    expect(markdown).toContain("Cases: 1 fixed, 1 regressed, 0 passing in both, 1 failing in both, 2 in one file only.");
    expect(markdown).toContain("| travel | 0.0% (0 of 1) | 100.0% (2 of 2) | +100.0 points |");
    expect(markdown).toContain("| travel-case | fixed | travel (1 of 1) | none |");
    expect(markdown).toContain("| duration | 10.0s | 12.0s | +2.0s |");
    expect(markdown).toContain("| input tokens | 9000 | 10400 | +1400 |");
  });
});

describe("parseResultFile", () => {
  it("reads a file written before trials and models existed", () => {
    const old = { meta: { ranAt: "2026-12-03T23:04:14.826Z", mode: "real", prices: null }, runs: [{ case: { id: "a" }, run: { plan: null, durationMs: 1, toolCalls: 1, inputTokens: 1, outputTokens: 1 }, checks: [{ check: "stops", status: "fail", detail: "x" }] }] };

    const parsed = parseResultFile(old);

    expect(parsed.runs[0].run.trial).toBe(1);
    expect(renderDiff(diffResults(parsed, parsed), parsed, parsed)).toContain("| a | same, failing | stops (1 of 1) | stops (1 of 1) |");
  });

  it("refuses anything else with a plain message", () => {
    expect(() => parseResultFile({ runs: "nope" })).toThrow("Not a planner result file");
    expect(() => parseResultFile(null)).toThrow("Not a planner result file");
  });
});
