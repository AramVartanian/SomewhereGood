import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildResults, checkLabel, type RawReport } from "@/lib/results/build";
import { loadResults, readReports } from "@/lib/results/load";

const EVALS = path.join(process.cwd(), "docs", "evals");
const check = (pass: number, fail: number, unknown = 0) => ({ pass, fail, unknown, applicable: pass + fail, rate: pass + fail ? pass / (pass + fail) : null, interval: null });

function planner(ranAt: string, label: string | null, pass: number, fail: number, model = "claude-test-1-0"): RawReport {
  return {
    name: `planner-${ranAt.slice(0, 10)}-${label ?? "plain"}.json`,
    json: {
      meta: { ranAt, model, trials: 3, label },
      aggregate: {
        runs: 72,
        cases: new Array(24).fill({}),
        constraints: { overall: check(pass, fail, 2), perCheck: { travel: check(pass, fail), made_up: check(0, 0, 4) } },
        rejected: { proposed: 100, rejected: 1 },
        inventedInPlans: 0,
        decline: { correct: 72, total: 72 },
        perPlan: { durationMs: { median: 10_500 }, toolCalls: { median: 4 }, searches: { median: 2 } },
        errors: { count: 0 },
      },
    },
  };
}

function booking(model: string, date: string, extra: Record<string, unknown> = {}): RawReport {
  return {
    name: `booking-${date}-${model}.json`,
    json: {
      kind: "booking",
      date,
      model,
      guard: "enforce",
      trials: 3,
      aggregate: { runs: 72, successes: 70, successRate: 70 / 72, interval: { low: 0.9, high: 0.99 }, cases: 24, reliableCases: 22, medianDurationS: 15.2, medianCost: 0.0008, ...extra },
    },
  };
}

function withTrials(report: RawReport, trials: number): RawReport {
  const json = report.json as { meta: Record<string, unknown> };
  return { ...report, name: report.name.replace(".json", `-${String(json.meta.model)}.json`), json: { ...json, meta: { ...json.meta, trials } } };
}

describe("buildResults", () => {
  it("uses the latest planner run as the figure and the run labelled before as the comparison", () => {
    const data = buildResults([planner("2026-12-04T00:03:00Z", "before", 90, 10), planner("2026-12-04T00:10:00Z", "after", 98, 2), planner("2026-12-03T23:00:00Z", null, 50, 50)]);
    expect(data.planner?.overall).toMatchObject({ passed: 98, of: 100 });
    expect(data.planner?.before?.overall).toMatchObject({ passed: 90, of: 100 });
    expect(data.planner).toMatchObject({ cases: 24, trials: 3, requests: 72, undecided: 2, proposedPlaces: 100, rejectedPlaces: 1, inventedInPlans: 0, medianSeconds: 10.5, medianToolCalls: 4 });
    expect(data.planner?.date).toBe("2026-12-04");
  });

  it("has no comparison when there is no earlier before run for the same model", () => {
    const data = buildResults([planner("2026-12-04T00:03:00Z", "before", 90, 10, "other-model"), planner("2026-12-04T00:10:00Z", "after", 98, 2)]);
    expect(data.planner?.before).toBeNull();
  });

  it("takes the headline from the model of the before and after pair, not a later quick run of another model", () => {
    const quick = withTrials(planner("2026-12-05T09:00:00Z", null, 10, 0, "claude-quick-1-0"), 1);
    const data = buildResults([planner("2026-12-04T00:03:00Z", "before", 90, 10), planner("2026-12-04T00:10:00Z", "after", 98, 2), quick]);
    expect(data.planner?.model).toBe("claude-test-1-0");
    expect(data.planner?.overall).toMatchObject({ passed: 98, of: 100 });
    expect(data.planner?.before?.overall).toMatchObject({ passed: 90, of: 100 });
  });

  it("picks the pair with the most trials when there are several", () => {
    const small = [planner("2026-12-05T00:03:00Z", "before", 1, 1, "small"), planner("2026-12-05T00:10:00Z", "after", 2, 0, "small")].map((r) => withTrials(r, 1));
    const big = [planner("2026-12-04T00:03:00Z", "before", 90, 10, "big"), planner("2026-12-04T00:10:00Z", "after", 98, 2, "big")].map((r) => withTrials(r, 5));
    expect(buildResults([...small, ...big]).planner?.model).toBe("big");
  });

  it("gives the same figures whatever order the files come in, breaking date ties by file name", () => {
    const reports = [
      planner("2026-12-04T00:10:00Z", null, 98, 2, "a-model"),
      { ...planner("2026-12-04T00:10:00Z", null, 50, 50, "b-model"), name: "planner-2026-12-04-zzz.json" },
      booking("claude-sonnet-5-5", "2026-12-04"),
      { ...booking("claude-sonnet-5-5", "2026-12-04", { successes: 10 }), name: "booking-2026-12-04-zz-claude-sonnet-5-5.json" },
      { name: "detect-2026-12-03-a.json", json: { date: "2026-12-03", rows: [{ name: "A", expected: "aleno", got: "aleno", hasLink: true, verdict: "right" }] } },
      { name: "detect-2026-12-03-b.json", json: { date: "2026-12-03", rows: [] } },
    ];
    const forward = buildResults(reports);
    const backward = buildResults([...reports].reverse());
    expect(backward).toEqual(forward);
    expect(forward.planner?.model).toBe("b-model");
    expect(forward.booking[0].passed).toBe(10);
    expect(forward.detect).toBeNull();
  });

  it("drops checks that were never decided from the rate and labels known checks in plain words", () => {
    const row = buildResults([planner("2026-12-04T00:10:00Z", null, 5, 5)]).planner?.perCheck ?? [];
    expect(row.find((r) => r.id === "made_up")).toMatchObject({ rate: null, undecided: 4, label: "made up" });
    expect(row.find((r) => r.id === "travel")?.label).toBe("Within the travel limit");
    expect(checkLabel("time_window")).toBe("Inside the time window");
  });

  it("returns booking models once each, latest date wins, guard-off runs and legacy files left out", () => {
    const data = buildResults([
      booking("claude-sonnet-5-5", "2026-12-01"),
      booking("claude-sonnet-5-5", "2026-12-04"),
      booking("claude-haiku-5-5", "2026-12-04"),
      { name: "booking-2026-12-04-claude-opus-5-5-guard-off.json", json: { ...(booking("claude-opus-5-5", "2026-12-04").json as object), guard: "off" } },
      { name: "booking-2026-12-04.json", json: { date: "2026-12-04", model: "claude-sonnet-5-5", aggregate: { runs: 24 } } },
    ]);
    expect(data.booking.map((b) => [b.model, b.date])).toEqual([["claude-haiku-5-5", "2026-12-04"], ["claude-sonnet-5-5", "2026-12-04"]]);
    expect(data.booking[0]).toMatchObject({ runs: 72, passed: 70, cases: 24, reliableCases: 22, medianSeconds: 15.2, medianCostUsd: 0.0008, confirmPressed: null });
  });

  it("reads detection rows into counts", () => {
    const rows = [
      { name: "A", expected: "aleno", got: "aleno", hasLink: true, verdict: "right" },
      { name: "B", expected: "aleno", got: "could not read the site", hasLink: false, verdict: "unreadable" },
      { name: "C", expected: "foratable", got: "foratable", hasLink: false, verdict: "right" },
      { name: "D", expected: "none or contact", got: "contact", hasLink: false, verdict: "right" },
    ];
    const data = buildResults([{ name: "detect-2026-12-03.json", json: { date: "2026-12-03", rows } }]);
    expect(data.detect).toMatchObject({ sites: 4, read: 3, right: 3, withSystem: 2, withLink: 1 });
    expect(data.detect?.labels[0]).toEqual({ label: "aleno", count: 2 });
  });

  it("ignores files it does not know, that are broken or that have the wrong shape", () => {
    const data = buildResults([
      { name: "attacks-2026-12-05.json", json: { something: 1 } },
      { name: "planner-2026-12-04.json", json: { meta: {} } },
      { name: "booking-x.json", json: null },
      { name: "detect-x.json", json: { date: "x", rows: [] } },
      { name: "README.json", json: [] },
    ]);
    expect(data).toEqual({ planner: null, booking: [], detect: null });
  });
});

describe("the committed reports", () => {
  it("load into the figures the README states", () => {
    const data = loadResults();
    expect(data.planner?.cases).toBe(24);
    expect(data.planner?.inventedInPlans).toBe(0);
    expect(data.booking.length).toBeGreaterThanOrEqual(3);
    expect(data.detect?.sites).toBe(12);
    const after = JSON.parse(readFileSync(path.join(EVALS, "planner-2026-12-04-claude-sonnet-5-5-after.json"), "utf8"));
    expect(data.planner?.overall?.passed).toBe(after.aggregate.constraints.overall.pass);
  });

  it("an unreadable folder gives nothing, not an error", () => {
    expect(readReports(path.join(EVALS, "does-not-exist"))).toEqual([]);
    expect(loadResults(path.join(EVALS, "does-not-exist"))).toEqual({ planner: null, booking: [], detect: null });
  });

  it("skips a file that is not JSON and lists the rest sorted by name", () => {
    const names = readReports(EVALS).map((r) => r.name);
    expect(names.every((n) => n.endsWith(".json"))).toBe(true);
    expect(names).toEqual([...names].sort());
  });
});
