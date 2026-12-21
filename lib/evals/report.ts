import { LONG_DASH } from "./case-schema";
import type { Aggregate, CaseReliability, CheckTally, Spread } from "./planner-aggregate";
import { CHECK_NAMES, type CheckStatus, type ScoredRun, type TokenPrices } from "./types";

export interface ReportMeta {
  /** When the harness ran (real time). */
  ranAt: string;
  /** Reference time given to the planner. */
  nowIso: string;
  mode: "dry" | "real";
  prices: TokenPrices | null;
  /** Model the planner ran on ("scripted" in a dry run). */
  model: string;
  /** How often every case was run. */
  trials: number;
  /** Free name given with --label, or null. */
  label: string | null;
}

/** File name without extension: planner-<date>-<model>[-<label>]. Model and label are already limited to plain characters. */
export function reportBaseName(meta: Pick<ReportMeta, "ranAt" | "model" | "label">): string {
  return ["planner", meta.ranAt.slice(0, 10), meta.model, ...(meta.label ? [meta.label] : [])].join("-");
}

/** The base name itself when it is free, otherwise the first of base-2, base-3, ... so an earlier report is never overwritten. */
export function firstFreeName(base: string, isTaken: (name: string) => boolean): string {
  if (!isTaken(base)) return base;
  let n = 2;
  while (isTaken(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

const MS_PER_SECOND = 1_000;
const PERCENT = 100;
const COST_DECIMALS = 4;
const NONE = "n/a";
const STATUS_MARK: Readonly<Record<CheckStatus, string>> = { pass: "pass", fail: "FAIL", unknown: "unknown", not_applicable: "-" };
const LONG_DASH_WITH_SPACES = new RegExp(`\\s*${LONG_DASH}\\s*`, "g");
const DRY_WARNING = "**Dry run.** Scripted planner and canned places: these numbers exercise the harness and say nothing about the real planner.";

/** Report text never carries the long dash or a table-breaking pipe or newline. */
function clean(text: string): string {
  return text.replace(LONG_DASH_WITH_SPACES, ", ").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
}

const percent = (rate: number | null): string => (rate === null ? NONE : `${(rate * PERCENT).toFixed(1)}%`);
const count = (value: number | null): string => (value === null ? NONE : String(Math.round(value)));
const seconds = (ms: number | null): string => (ms === null ? NONE : `${(ms / MS_PER_SECOND).toFixed(1)}s`);
const money = (value: number | null): string => (value === null ? "not computed" : value.toFixed(COST_DECIMALS));

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.map(clean).join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line)].join("\n");
}

const interval = (t: CheckTally): string => (t.interval ? `${percent(t.interval.low)} to ${percent(t.interval.high)}` : NONE);

function tallyRow(name: string, t: CheckTally): string[] {
  return [name, percent(t.rate), interval(t), String(t.pass), String(t.fail), String(t.unknown), String(t.notApplicable)];
}

function spreadRow(name: string, s: Spread | null, format: (value: number | null) => string): string[] {
  return s ? [name, format(s.median), format(s.p90), String(s.count)] : [name, "not computed", "not computed", "0"];
}

function summaryLines(a: Aggregate): string[] {
  const d = a.decline;
  return [
    `- Runs: ${a.runs}, of which ${a.plans} produced a plan`,
    `- Cases with no failed check in any trial: ${a.cases.filter((c) => c.allPassed).length} of ${a.cases.length}`,
    `- Constraint satisfaction: ${percent(a.constraints.overall.rate)} (${a.constraints.overall.pass} of ${a.constraints.overall.applicable} decided checks; ${a.constraints.overall.unknown} unknown, shown separately)`,
    `- Proposed but rejected places: ${percent(a.rejected.rate)} (${a.rejected.rejected} of ${a.rejected.proposed} proposed)`,
    `- Invented places reaching a plan: ${a.inventedInPlans} (must be 0)`,
    `- Decline accuracy: ${percent(d.accuracy)} (${d.correct} of ${d.total}; ${d.caughtDeclines} of ${d.expectedDeclines} expected declines caught, ${d.falseDeclines.length} false declines, ${d.errored} errored runs counted as not correct)`,
    `- Errors: ${a.errors.count} of ${a.runs} runs (${percent(a.errors.rate)}), expected declines not counted`,
    `- Estimated cost per plan (median): ${money(a.perPlan.cost?.median ?? null)}; all runs together: ${money(a.totals.cost)}`,
    ...(a.verification ? [`- Places re-checked against Google: ${a.verification.checked - a.verification.missing} of ${a.verification.checked} exist`] : []),
  ];
}

function performanceTable(a: Aggregate): string {
  const p = a.perPlan;
  return table(
    ["Per plan", "Median", "p90", "Plans"],
    [
      spreadRow("Duration", p.durationMs, seconds),
      spreadRow("Tool calls", p.toolCalls, count),
      spreadRow("Google searches", p.searches, count),
      spreadRow("Input tokens", p.inputTokens, count),
      spreadRow("Output tokens", p.outputTokens, count),
      spreadRow("Estimated cost", p.cost, money),
    ],
  );
}

function errorTable(a: Aggregate): string {
  const codes = Object.entries(a.errors.byCode);
  if (codes.length === 0) return "No errors.";
  return table(["Error code", "Runs"], codes.map(([code, runs]) => [code, String(runs)]));
}

function caseRow(s: ScoredRun): string[] {
  const result = s.run.plan ? "plan" : (s.run.errorCode ?? "error");
  const marks = CHECK_NAMES.map((name) => STATUS_MARK[s.checks.find((c) => c.check === name)?.status ?? "not_applicable"]);
  return [s.evalCase.id, String(s.run.trial), result, ...marks, seconds(s.run.durationMs), String(s.run.toolCalls), `${s.run.inputTokens} / ${s.run.outputTokens}`];
}

/** One line per check with this status: which case and trial, which check, and the plain reason. */
function findings(scored: readonly ScoredRun[], status: CheckStatus): string[] {
  return scored.flatMap((s) => s.checks.filter((c) => c.status === status).map((c) => `- ${s.evalCase.id}, trial ${s.run.trial}: ${c.check}: ${clean(c.detail)}`));
}

function reliabilityRow(c: CaseReliability): string[] {
  const failed = c.failed.map((f) => `${f.check} (${f.trials} of ${c.trials})`).join(", ") || "none";
  return [c.caseId, `${c.cleanTrials} of ${c.trials}`, c.allPassed ? "yes" : "NO", failed, c.unknown.join(", ") || "none"];
}

function uncheckedLines(scored: readonly ScoredRun[]): string[] {
  return scored.filter((s) => s.run.trial === 1 && s.evalCase.expect.unchecked.length > 0).map((s) => `- ${s.evalCase.id}: ${s.evalCase.expect.unchecked.map(clean).join("; ")}`);
}

/** The report as Markdown: summary, per-check rates, performance, errors and one row per case. */
export function renderMarkdown(scored: readonly ScoredRun[], aggregate: Aggregate, meta: ReportMeta): string {
  const prices = meta.prices ? `${meta.prices.inputPerMillion} in, ${meta.prices.outputPerMillion} out per million tokens` : "not given, cost not computed";
  const blocks = [
    `# Planner evaluation, ${meta.ranAt.slice(0, 10)}`,
    ...(meta.mode === "dry" ? [DRY_WARNING] : []),
    `Mode: ${meta.mode}. Model: ${meta.model}. Trials per case: ${meta.trials}.${meta.label ? ` Label: ${meta.label}.` : ""} Reference time given to the planner: ${meta.nowIso}. Token prices: ${prices}.`,
    "## Summary",
    summaryLines(aggregate).join("\n"),
    "## Constraint checks",
    "Rate is passes over decided checks (pass plus fail), over all trials. The interval is the 95% Wilson interval around that rate: with few decided checks it is wide. Unknown means the data to decide was missing; it never counts as a pass.",
    table(["Check", "Rate", "95% interval", "Pass", "Fail", "Unknown", "Not applicable"], [...CHECK_NAMES.map((n) => tallyRow(n, aggregate.constraints.perCheck[n])), tallyRow("all checks", aggregate.constraints.overall)]),
    "## Time, calls and tokens",
    performanceTable(aggregate),
    `Totals over all runs: ${aggregate.totals.inputTokens} input tokens (${aggregate.totals.cacheReadTokens} read from cache), ${aggregate.totals.outputTokens} output tokens.`,
    "## Errors",
    errorTable(aggregate),
    "## Failures",
    "Every failed check, with the reason.",
    findings(scored, "fail").join("\n") || "None.",
    "## Reliability per case",
    "A case is reliable when no check failed in any of its trials. Unknown checks are not failures; they are listed in their own column.",
    table(["Case", "Trials without a failed check", "Every trial", "Failed checks (trials)", "Unknown checks"], aggregate.cases.map(reliabilityRow)),
    "## Runs",
    table(["Case", "Trial", "Result", ...CHECK_NAMES, "Time", "Tools", "Tokens in / out"], scored.map(caseRow)),
    "## Unknown checks",
    findings(scored, "unknown").join("\n") || "None.",
    "## Not automatically checked",
    "Group size, dietary needs and the other points below are in the requests but no check covers them. Read the plans in the JSON file to judge them.",
    uncheckedLines(scored).join("\n") || "None.",
  ];
  return `${blocks.join("\n\n")}\n`;
}

/** The full raw results: every run with its plan, events and check results. */
export function renderJson(scored: readonly ScoredRun[], aggregate: Aggregate, meta: ReportMeta): string {
  const runs = scored.map((s) => ({ case: s.evalCase, run: s.run, checks: s.checks }));
  return `${JSON.stringify({ meta, aggregate, runs }, null, 2)}\n`;
}

/** One screen for the terminal. */
export function renderSummary(aggregate: Aggregate, meta: ReportMeta): string {
  const p = aggregate.perPlan;
  const lines = [
    `Planner evaluation (${meta.mode === "dry" ? "DRY RUN, not real results" : "real run"}), model ${meta.model}, ${meta.trials} ${meta.trials === 1 ? "trial" : "trials"} per case${meta.label ? `, label ${meta.label}` : ""}`,
    ...summaryLines(aggregate).map((line) => line.replace(/^- /, "  ")),
    `  Duration per plan: median ${seconds(p.durationMs.median)}, p90 ${seconds(p.durationMs.p90)}`,
    `  Tool calls per plan: median ${count(p.toolCalls.median)}, p90 ${count(p.toolCalls.p90)}; searches: median ${count(p.searches.median)}, p90 ${count(p.searches.p90)}`,
    `  Tokens per plan: input median ${count(p.inputTokens.median)}, p90 ${count(p.inputTokens.p90)}; output median ${count(p.outputTokens.median)}, p90 ${count(p.outputTokens.p90)}`,
  ];
  return `${lines.join("\n")}\n`;
}
