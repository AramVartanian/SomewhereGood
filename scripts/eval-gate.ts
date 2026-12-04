/**
 * Planner gate: fails when a candidate planner report is clearly worse than
 * the committed baseline. Calls nothing unless --run is given.
 *   npm run eval:gate -- --candidate docs/evals/<report>.json
 *   npm run eval:gate -- --run --yes     (runs the planner set once; costs money)
 * See docs/evals/README.md.
 */
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { UsageError } from "@/lib/evals/cli";
import { GATE_USAGE, gateVerdict, newestBaseline, parseGateArgs, readFigures, renderGate, type GateOptions } from "@/lib/evals/gate";

const EVALS_DIR = "docs/evals";
const RUN_DIR = path.join(".eval-scratch", "gate");
const TSX_BIN = path.join("node_modules", ".bin", "tsx");
const EXIT_FAILED = 1;
const EXIT_USAGE = 2;

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, "utf8")) as unknown;
}

async function baselineFile(options: GateOptions): Promise<string> {
  if (options.baseline) return options.baseline;
  const newest = newestBaseline(await readdir(EVALS_DIR));
  if (!newest) throw new UsageError(`No planner-*-after.json in ${EVALS_DIR}; pass --baseline <file>`);
  return path.join(EVALS_DIR, newest);
}

/** Runs the existing planner eval once into its own folder and returns the report it wrote. */
async function runPlannerOnce(options: GateOptions): Promise<string> {
  if (!options.dry && !options.yes) throw new UsageError("A real run costs money: add --yes, or --dry to rehearse");
  const outDir = path.join(RUN_DIR, new Date().toISOString().replace(/[:.]/g, "-"));
  const args = ["--conditions=react-server", "scripts/eval-planner.ts", options.dry ? "--dry" : "--yes", "--out", outDir, "--label", "gate"];
  const result = spawnSync(TSX_BIN, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) throw new Error(`The planner run failed (exit code ${result.status ?? "none"})`);
  const report = (await readdir(outDir)).find((name) => name.endsWith(".json"));
  if (!report) throw new Error(`The planner run wrote no report to ${outDir}`);
  return path.join(outDir, report);
}

async function main(): Promise<void> {
  const options = parseGateArgs(process.argv.slice(2));
  if (options.help) return print(GATE_USAGE);
  const baseline = await baselineFile(options);
  const candidate = options.candidate ?? (await runPlannerOnce(options));
  const [base, cand] = [readFigures(await readJson(baseline)), readFigures(await readJson(candidate))];
  const verdict = gateVerdict(base, cand);
  print(`Baseline:  ${baseline}\nCandidate: ${candidate}\n`);
  print(renderGate(base, cand, verdict));
  if (!verdict.pass) process.exitCode = EXIT_FAILED;
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    process.stderr.write(`${error.message}\n\n${GATE_USAGE}`);
    process.exit(EXIT_USAGE);
  }
  process.stderr.write(`Gate failed to run: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(EXIT_FAILED);
});
