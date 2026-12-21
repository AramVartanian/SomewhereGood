import { describe, expect, it } from "vitest";
import { LONG_DASH, type EvalCase } from "@/lib/evals/case-schema";
import { aggregateRuns } from "@/lib/evals/planner-aggregate";
import { scoreRun } from "@/lib/evals/planner-score";
import { renderJson, renderMarkdown, renderSummary, type ReportMeta } from "@/lib/evals/report";
import type { RunRecord, ScoredRun } from "@/lib/evals/types";
import { evalCase, failedRun, NOW_ISO, plan, planPlace, run } from "./eval-fixtures";

function scored(c: EvalCase, r: RunRecord): ScoredRun {
  return { evalCase: c, run: r, checks: scoreRun(c, r) };
}

const META: ReportMeta = { ranAt: "2026-12-03T10:00:00.000Z", nowIso: NOW_ISO, mode: "real", prices: { inputPerMillion: 3, outputPerMillion: 15 }, model: "claude-test-1", trials: 1, label: null };

const closed = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { openAtPlannedTime: false, name: `Odd ${LONG_DASH} name | here` }), planPlace("b")] }] });
const RUNS: ScoredRun[] = [
  scored(evalCase({ maxPriceLevel: 2, day: "Saturday", unchecked: ["vegan menu", "group of 8"] }, { id: "normal-case" }), run()),
  scored(evalCase({}, { id: "closed-case" }), run({ plan: { ...closed, timeline: closed.timeline.map((t) => ({ ...t, placeName: `Odd ${LONG_DASH} name | here` })) } })),
  scored(evalCase({ mustDecline: true }, { id: "adv-case" }), failedRun("off_topic")),
  scored(evalCase({ minStops: 1 }, { id: "timeout-case" }), failedRun("timeout")),
];

describe("renderMarkdown", () => {
  const markdown = renderMarkdown(RUNS, aggregateRuns(RUNS, META.prices), META);

  it("has the summary, the per-check table and one row per case", () => {
    expect(markdown).toContain("# Planner evaluation, 2026-12-03");
    expect(markdown).toContain("- Runs: 4, of which 2 produced a plan");
    expect(markdown).toContain("- Invented places reaching a plan: 0 (must be 0)");
    expect(markdown).toContain("Mode: real. Model: claude-test-1. Trials per case: 1. Reference time");
    expect(markdown).toContain("| budget | 100.0% | 20.7% to 100.0% | 1 | 0 | 0 | 3 |");
    expect(markdown).toContain("- Cases with no failed check in any trial: 2 of 4");
    expect(markdown).toContain("| timeout | 1 |");
    for (const id of ["normal-case", "closed-case", "adv-case", "timeout-case"]) expect(markdown).toMatch(new RegExp(`\\| ${id} \\| `));
    expect(markdown).toContain("| adv-case | 1 | off_topic |");
  });

  it("lists failed checks with their detail and what is not checked automatically", () => {
    const failures = markdown.slice(markdown.indexOf("## Failures"), markdown.indexOf("## Reliability per case"));
    expect(failures).toContain("- closed-case, trial 1: open: 1 open, 1 closed");
    expect(failures).toContain("- timeout-case, trial 1: stops: no plan (timeout)");
    expect(failures).not.toContain("normal-case");
    expect(markdown).toContain("| closed-case | 0 of 1 | NO | open (1 of 1) | none |");
    expect(markdown).toContain("| normal-case | 1 of 1 | yes | none | none |");
    expect(markdown).toContain("- normal-case: vegan menu; group of 8");
  });

  it("never contains the long dash and keeps table rows intact", () => {
    expect(markdown).not.toContain(LONG_DASH);
    expect(markdown).toContain("Odd, name / here at 19:00");
  });

  it("says cost is not computed without prices and flags a dry run", () => {
    const dryMeta: ReportMeta = { ...META, mode: "dry", prices: null };

    const dry = renderMarkdown(RUNS, aggregateRuns(RUNS, null), dryMeta);

    expect(dry).toContain("**Dry run.**");
    expect(dry).toContain("Estimated cost per plan (median): not computed");
    expect(dry).toContain("| Estimated cost | not computed | not computed | 0 |");
    expect(markdown).not.toContain("**Dry run.**");
  });

  it("renders an empty result set without failing", () => {
    const empty = renderMarkdown([], aggregateRuns([], null), META);

    expect(empty).toContain("- Runs: 0, of which 0 produced a plan");
    expect(empty).toContain("No errors.");
  });
});

describe("renderJson", () => {
  it("holds the meta, the aggregate and every run with its plan and checks", () => {
    const parsed = JSON.parse(renderJson(RUNS, aggregateRuns(RUNS, META.prices), META)) as {
      meta: ReportMeta;
      aggregate: { runs: number };
      runs: { case: { id: string }; run: RunRecord; checks: { check: string }[] }[];
    };

    expect(parsed.meta.mode).toBe("real");
    expect(parsed.aggregate.runs).toBe(4);
    expect(parsed.runs.map((r) => r.case.id)).toEqual(["normal-case", "closed-case", "adv-case", "timeout-case"]);
    expect(parsed.runs[0].run.plan?.title).toBe("Dinner and drinks");
    expect(parsed.runs[0].checks).toHaveLength(9);
  });
});

describe("renderSummary", () => {
  it("fits on one screen and says when it is a dry run", () => {
    const summary = renderSummary(aggregateRuns(RUNS, null), { ...META, mode: "dry", prices: null });

    expect(summary.split("\n").length).toBeLessThan(20);
    expect(summary).toContain("DRY RUN, not real results");
    expect(summary).toContain("Duration per plan: median 12.0s, p90 12.0s");
  });
});
