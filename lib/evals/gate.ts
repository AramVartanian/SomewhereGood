import { z } from "zod";
import { UsageError } from "./cli";

/**
 * The planner gate: compares a candidate planner report with a baseline and
 * fails on a real drop. Pure; scripts/eval-gate.ts does the file work.
 */

/** Largest allowed drop in constraint satisfaction, in percentage points. */
export const MAX_CONSTRAINT_DROP_POINTS = 2;
/** Largest allowed rise in the error rate, in percentage points. */
export const MAX_ERROR_RISE_POINTS = 5;
const POINTS = 100;
const BASELINE_PATTERN = /^planner-\d{4}-\d{2}-\d{2}.*-after(?:-\d+)?\.json$/;

export interface GateFigures {
  /** Passes over decided checks, 0 to 1; null when nothing was decided. */
  constraintRate: number | null;
  inventedInPlans: number;
  /** Runs that ended with an error, 0 to 1. */
  errorRate: number;
}

export interface GateVerdict {
  pass: boolean;
  /** One plain sentence per broken rule. */
  reasons: string[];
}

const reportSchema = z.object({
  aggregate: z.object({
    constraints: z.object({ overall: z.object({ rate: z.number().min(0).max(1).nullable() }) }),
    inventedInPlans: z.number().int().min(0),
    errors: z.object({ rate: z.number().min(0).max(1).nullable() }),
  }),
});

/** The three figures of a planner report JSON (as written by scripts/eval-planner.ts). */
export function readFigures(json: unknown): GateFigures {
  const parsed = reportSchema.safeParse(json);
  if (!parsed.success) throw new Error(`not a planner report: ${parsed.error.issues[0]?.path.join(".") ?? "unknown field"}`);
  const { constraints, inventedInPlans, errors } = parsed.data.aggregate;
  return { constraintRate: constraints.overall.rate, inventedInPlans, errorRate: errors.rate ?? 0 };
}

const points = (rate: number): number => rate * POINTS;

export function gateVerdict(baseline: GateFigures, candidate: GateFigures): GateVerdict {
  const reasons: string[] = [];
  if (candidate.constraintRate === null) {
    reasons.push("The candidate has no decided checks.");
  } else if (baseline.constraintRate !== null) {
    const drop = points(baseline.constraintRate) - points(candidate.constraintRate);
    if (drop > MAX_CONSTRAINT_DROP_POINTS) reasons.push(`Constraint satisfaction is ${drop.toFixed(1)} points below the baseline (limit ${MAX_CONSTRAINT_DROP_POINTS}).`);
  }
  if (candidate.inventedInPlans > 0) reasons.push(`${candidate.inventedInPlans} invented ${candidate.inventedInPlans === 1 ? "place" : "places"} reached a plan (must be 0).`);
  const rise = points(candidate.errorRate) - points(baseline.errorRate);
  if (rise > MAX_ERROR_RISE_POINTS) reasons.push(`The error rate rose by ${rise.toFixed(1)} points (limit ${MAX_ERROR_RISE_POINTS}).`);
  return { pass: reasons.length === 0, reasons };
}

const percent = (rate: number | null): string => (rate === null ? "n/a" : `${points(rate).toFixed(1)}%`);

/** A short table, baseline against candidate, and the verdict. */
export function renderGate(baseline: GateFigures, candidate: GateFigures, verdict: GateVerdict): string {
  const rows = [
    "| Figure | Baseline | Candidate |",
    "| --- | --- | --- |",
    `| Constraint satisfaction | ${percent(baseline.constraintRate)} | ${percent(candidate.constraintRate)} |`,
    `| Invented places in plans | ${baseline.inventedInPlans} | ${candidate.inventedInPlans} |`,
    `| Error rate | ${percent(baseline.errorRate)} | ${percent(candidate.errorRate)} |`,
  ];
  const lines = verdict.pass ? ["Verdict: PASS"] : ["Verdict: FAIL", ...verdict.reasons.map((r) => `- ${r}`)];
  return `${[...rows, "", ...lines].join("\n")}\n`;
}

/** The newest planner "after" report among file names; names start with the date, so the last in order is the newest. */
export function newestBaseline(fileNames: readonly string[]): string | null {
  return [...fileNames].filter((name) => BASELINE_PATTERN.test(name)).sort().at(-1) ?? null;
}

export interface GateOptions {
  baseline: string | null;
  candidate: string | null;
  run: boolean;
  yes: boolean;
  dry: boolean;
  help: boolean;
}

export const GATE_USAGE = `Usage: npm run eval:gate -- [flags]
  --baseline <file>   planner report JSON to compare with (default: the newest docs/evals/planner-*-after.json)
  --candidate <file>  planner report JSON to judge
  --run               run the planner set once and judge that run instead of a file
  --yes               required with --run for a real run (it costs money)
  --dry               with --run: scripted planner, no network (rehearsal only, the figures mean nothing)
  --help
`;

const BOOLEANS = { "--run": "run", "--yes": "yes", "--dry": "dry", "--help": "help" } as const;
const VALUES = { "--baseline": "baseline", "--candidate": "candidate" } as const;

export function parseGateArgs(argv: readonly string[]): GateOptions {
  const options: GateOptions = { baseline: null, candidate: null, run: false, yes: false, dry: false, help: false };
  const set = { ...options } as Record<string, string | boolean | null>;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg in BOOLEANS) {
      set[BOOLEANS[arg as keyof typeof BOOLEANS]] = true;
    } else if (arg in VALUES) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${arg} needs a value`);
      set[VALUES[arg as keyof typeof VALUES]] = value;
      i += 1;
    } else {
      throw new UsageError(`Unknown flag: ${arg}`);
    }
  }
  const result = set as unknown as GateOptions;
  if (result.help) return result;
  if (result.run && result.candidate) throw new UsageError("Give either --candidate or --run, not both");
  if (!result.run && !result.candidate) throw new UsageError("Give --candidate <file>, or --run --yes to run the planner set once");
  return result;
}
