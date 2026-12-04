import { z } from "zod";
import { percentile } from "./planner-aggregate";
import { CHECK_NAMES } from "./types";

/**
 * Compares two planner result files (a before and an after run). Everything
 * is recomputed from the runs in the files, so a file written before trials,
 * models and labels existed can still be compared.
 */

const MEDIAN = 0.5;
const PERCENT = 100;
const MS_PER_SECOND = 1_000;
const NONE = "n/a";

const resultFileSchema = z.object({
  meta: z.object({ ranAt: z.string().optional(), mode: z.string().optional(), model: z.string().optional(), trials: z.number().optional(), label: z.string().nullable().optional() }).default({}),
  runs: z.array(
    z.object({
      case: z.object({ id: z.string() }),
      run: z.object({
        trial: z.number().default(1),
        plan: z.unknown().optional(),
        durationMs: z.number(),
        toolCalls: z.number(),
        inputTokens: z.number(),
        outputTokens: z.number(),
      }),
      checks: z.array(z.object({ check: z.string(), status: z.string() })),
    }),
  ),
});

export type ResultFile = z.infer<typeof resultFileSchema>;
type FileRun = ResultFile["runs"][number];

/** Reads a parsed result JSON. Throws with a plain message when it is not a planner result file. */
export function parseResultFile(value: unknown): ResultFile {
  const parsed = resultFileSchema.safeParse(value);
  if (!parsed.success) throw new Error(`Not a planner result file: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
  return parsed.data;
}

export interface RateSide {
  pass: number;
  /** pass + fail. */
  decided: number;
  rate: number | null;
}

export interface CheckDiff {
  check: string;
  before: RateSide;
  after: RateSide;
  /** Change of the rate in percentage points; null when a side has no decided checks. */
  deltaPoints: number | null;
}

export type CaseChange = "fixed" | "regressed" | "same, passing" | "same, failing" | "only before" | "only after";

export interface CaseDiff {
  caseId: string;
  change: CaseChange;
  /** Failed checks with the trials they failed in, for example "travel (2 of 3)". */
  before: string[];
  after: string[];
}

export interface MetricDiff {
  name: "duration" | "tool calls" | "input tokens" | "output tokens";
  before: number | null;
  after: number | null;
  delta: number | null;
}

export interface PlannerDiff {
  checks: CheckDiff[];
  cases: CaseDiff[];
  /** Medians over runs that produced a plan. */
  metrics: MetricDiff[];
  counts: Record<CaseChange, number>;
}

function side(runs: readonly FileRun[], check: string): RateSide {
  const statuses = runs.flatMap((r) => r.checks.filter((c) => c.check === check).map((c) => c.status));
  const pass = statuses.filter((s) => s === "pass").length;
  const decided = pass + statuses.filter((s) => s === "fail").length;
  return { pass, decided, rate: decided > 0 ? pass / decided : null };
}

function checkNames(files: readonly ResultFile[]): string[] {
  const seen = new Set(files.flatMap((f) => f.runs.flatMap((r) => r.checks.map((c) => c.check))));
  const known = (CHECK_NAMES as readonly string[]).filter((n) => seen.has(n));
  return [...known, ...[...seen].filter((n) => !known.includes(n)).sort()];
}

/** Failed checks of one case over its trials; null when the case is not in the file. */
function failedChecks(file: ResultFile, caseId: string): string[] | null {
  const trials = file.runs.filter((r) => r.case.id === caseId);
  if (trials.length === 0) return null;
  const names = [...new Set(trials.flatMap((t) => t.checks.filter((c) => c.status === "fail").map((c) => c.check)))];
  return names.map((name) => `${name} (${trials.filter((t) => t.checks.some((c) => c.check === name && c.status === "fail")).length} of ${trials.length})`);
}

function caseChange(before: string[] | null, after: string[] | null): CaseChange {
  if (before === null) return "only after";
  if (after === null) return "only before";
  if (before.length > 0 && after.length === 0) return "fixed";
  if (before.length === 0 && after.length > 0) return "regressed";
  return after.length === 0 ? "same, passing" : "same, failing";
}

function metric(name: MetricDiff["name"], before: ResultFile, after: ResultFile, pick: (run: FileRun["run"]) => number): MetricDiff {
  const median = (file: ResultFile) => percentile(file.runs.filter((r) => r.run.plan !== null && r.run.plan !== undefined).map((r) => pick(r.run)), MEDIAN);
  const [b, a] = [median(before), median(after)];
  return { name, before: b, after: a, delta: b === null || a === null ? null : a - b };
}

/** What changed from the before run to the after run. Pure. */
export function diffResults(before: ResultFile, after: ResultFile): PlannerDiff {
  const checks = checkNames([before, after]).map((check) => {
    const [b, a] = [side(before.runs, check), side(after.runs, check)];
    return { check, before: b, after: a, deltaPoints: b.rate === null || a.rate === null ? null : (a.rate - b.rate) * PERCENT };
  });
  const ids = [...new Set([...before.runs, ...after.runs].map((r) => r.case.id))];
  const cases = ids.map((caseId) => {
    const [b, a] = [failedChecks(before, caseId), failedChecks(after, caseId)];
    return { caseId, change: caseChange(b, a), before: b ?? [], after: a ?? [] };
  });
  const count = (change: CaseChange) => cases.filter((c) => c.change === change).length;
  return {
    checks,
    cases,
    metrics: [
      metric("duration", before, after, (r) => r.durationMs),
      metric("tool calls", before, after, (r) => r.toolCalls),
      metric("input tokens", before, after, (r) => r.inputTokens),
      metric("output tokens", before, after, (r) => r.outputTokens),
    ],
    counts: { fixed: count("fixed"), regressed: count("regressed"), "same, passing": count("same, passing"), "same, failing": count("same, failing"), "only before": count("only before"), "only after": count("only after") },
  };
}

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

const rate = (s: RateSide): string => (s.rate === null ? NONE : `${(s.rate * PERCENT).toFixed(1)}% (${s.pass} of ${s.decided})`);
const signed = (value: number | null, digits = 0, unit = ""): string => (value === null ? NONE : `${value > 0 ? "+" : ""}${value.toFixed(digits)}${unit}`);

function metricRow(m: MetricDiff): string[] {
  const isTime = m.name === "duration";
  const show = (v: number | null) => (v === null ? NONE : isTime ? `${(v / MS_PER_SECOND).toFixed(1)}s` : String(Math.round(v)));
  const delta = m.delta === null ? NONE : isTime ? signed(m.delta / MS_PER_SECOND, 1, "s") : signed(m.delta);
  return [m.name, show(m.before), show(m.after), delta];
}

function describe(file: ResultFile, name: string): string {
  const m = file.meta;
  const trials = Math.max(1, ...file.runs.map((r) => r.run.trial));
  const parts = [m.ranAt?.slice(0, 10), m.model, m.label, m.mode === "dry" ? "DRY RUN" : null, `${file.runs.length} runs, ${trials} ${trials === 1 ? "trial" : "trials"} per case`];
  return `- ${name}: ${parts.filter(Boolean).join(", ")}`;
}

/** The comparison as Markdown: per check, per case, and the change in time, calls and tokens. */
export function renderDiff(diff: PlannerDiff, before: ResultFile, after: ResultFile): string {
  const c = diff.counts;
  const blocks = [
    "# Planner evaluation: before and after",
    [describe(before, "Before"), describe(after, "After")].join("\n"),
    `Cases: ${c.fixed} fixed, ${c.regressed} regressed, ${c["same, passing"]} passing in both, ${c["same, failing"]} failing in both${c["only before"] + c["only after"] > 0 ? `, ${c["only before"] + c["only after"]} in one file only` : ""}. A case passes when no check failed in any of its trials.`,
    "## Per check",
    "Rate is passes over decided checks, over all trials. With this few cases a change of one or two checks is within run to run noise; compare with several trials before reading much into it.",
    table(["Check", "Before", "After", "Change"], diff.checks.map((k) => [k.check, rate(k.before), rate(k.after), signed(k.deltaPoints, 1, " points")])),
    "## Per case",
    table(["Case", "Change", "Failed before", "Failed after"], diff.cases.map((k) => [k.caseId, k.change, k.before.join(", ") || "none", k.after.join(", ") || "none"])),
    "## Time, calls and tokens (median per plan)",
    table(["Measure", "Before", "After", "Change"], diff.metrics.map(metricRow)),
  ];
  return `${blocks.join("\n\n")}\n`;
}
