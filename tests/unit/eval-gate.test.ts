import { describe, expect, it } from "vitest";
import { gateVerdict, newestBaseline, parseGateArgs, readFigures, renderGate, type GateFigures } from "@/lib/evals/gate";
import { UsageError } from "@/lib/evals/cli";

const report = (rate: number | null, invented = 0, errorRate: number | null = 0) => ({
  meta: { model: "m" },
  aggregate: { constraints: { overall: { rate } }, inventedInPlans: invented, errors: { rate: errorRate } },
  runs: [],
});

const base: GateFigures = { constraintRate: 0.987, inventedInPlans: 0, errorRate: 0 };

describe("readFigures", () => {
  it("reads the three figures from a planner report", () => {
    expect(readFigures(report(0.961, 1, 0.05))).toEqual({ constraintRate: 0.961, inventedInPlans: 1, errorRate: 0.05 });
  });

  it("reads a missing error rate as zero and refuses a file that is not a planner report", () => {
    expect(readFigures(report(0.9, 0, null)).errorRate).toBe(0);
    expect(() => readFigures({ runs: [] })).toThrow(/not a planner report/);
  });
});

describe("gateVerdict", () => {
  it("passes a candidate within 2 points, without invented places and with a steady error rate", () => {
    expect(gateVerdict(base, { constraintRate: 0.97, inventedInPlans: 0, errorRate: 0.04 })).toEqual({ pass: true, reasons: [] });
  });

  it("fails a drop of more than 2 points in constraint satisfaction", () => {
    const verdict = gateVerdict(base, { ...base, constraintRate: 0.961 });

    expect(verdict.pass).toBe(false);
    expect(verdict.reasons[0]).toBe("Constraint satisfaction is 2.6 points below the baseline (limit 2).");
  });

  it("fails any invented place and an error rate up by more than 5 points", () => {
    const verdict = gateVerdict(base, { constraintRate: 0.99, inventedInPlans: 2, errorRate: 0.07 });

    expect(verdict.reasons).toEqual(["2 invented places reached a plan (must be 0).", "The error rate rose by 7.0 points (limit 5)."]);
  });

  it("fails a candidate with no decided checks", () => {
    expect(gateVerdict(base, { ...base, constraintRate: null }).reasons).toEqual(["The candidate has no decided checks."]);
  });
});

describe("renderGate", () => {
  it("prints the three figures side by side and the verdict", () => {
    const text = renderGate(base, { ...base, constraintRate: 0.961 }, gateVerdict(base, { ...base, constraintRate: 0.961 }));

    expect(text).toContain("| Constraint satisfaction | 98.7% | 96.1% |");
    expect(text).toContain("| Invented places in plans | 0 | 0 |");
    expect(text).toContain("| Error rate | 0.0% | 0.0% |");
    expect(text).toContain("Verdict: FAIL");
  });
});

describe("newestBaseline", () => {
  it("picks the newest committed after report", () => {
    const files = ["planner-2026-12-03.json", "planner-2026-12-04-claude-sonnet-5-5-before.json", "planner-2026-12-04-claude-sonnet-5-5-after.json", "planner-2026-11-30-x-after.json", "booking-2026-12-05-after.json"];

    expect(newestBaseline(files)).toBe("planner-2026-12-04-claude-sonnet-5-5-after.json");
    expect(newestBaseline(["planner-2026-12-03.json"])).toBeNull();
  });
});

describe("parseGateArgs", () => {
  it("reads the flags", () => {
    expect(parseGateArgs(["--baseline", "a.json", "--candidate", "b.json"])).toEqual({ baseline: "a.json", candidate: "b.json", run: false, yes: false, dry: false, help: false });
    expect(parseGateArgs(["--run", "--yes"])).toMatchObject({ run: true, yes: true, candidate: null });
  });

  it("refuses a missing candidate, both sources at once and unknown flags", () => {
    expect(() => parseGateArgs([])).toThrow(UsageError);
    expect(() => parseGateArgs(["--run", "--candidate", "b.json"])).toThrow(/either/);
    expect(() => parseGateArgs(["--nope"])).toThrow(/Unknown flag/);
    expect(() => parseGateArgs(["--baseline"])).toThrow(/needs a value/);
  });

  it("allows --help alone", () => {
    expect(parseGateArgs(["--help"]).help).toBe(true);
  });
});
