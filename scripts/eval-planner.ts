/**
 * Measures the planner against the cases in evals/planner.cases.ts.
 * Dry run (no network, no keys):
 *   npx tsx --conditions=react-server scripts/eval-planner.ts --dry --out <dir>
 * Real run (costs money: Claude, Google Places, Routes and Weather; reads keys from .env.local):
 *   npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/eval-planner.ts --yes
 * See docs/evals/README.md for what the numbers mean.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PLANNER_CASES } from "@/evals/planner.cases";
import type { EvalCase } from "@/lib/evals/case-schema";
import { parseArgs, selectCases, USAGE, UsageError, type EvalOptions } from "@/lib/evals/cli";
import { dryRunner } from "@/lib/evals/dry-run";
import { aggregateRuns } from "@/lib/evals/planner-aggregate";
import { planPlaceIds, scoreRun } from "@/lib/evals/planner-score";
import { firstFreeName, renderJson, renderMarkdown, renderSummary, reportBaseName, type ReportMeta } from "@/lib/evals/report";
import { runCase, runCases, type CaseRunner } from "@/lib/evals/run-case";
import type { PlaceVerification, RunRecord, ScoredRun } from "@/lib/evals/types";
import { activeModel } from "@/lib/ai/provider";

const EXIT_HARNESS_FAILED = 1;
const MS_PER_SECOND = 1_000;
/** Upper bounds per plan, from the planner's own limits (lib/agent/loop.ts and tools.ts). */
const MAX_MODEL_TURNS_PER_PLAN = 6;
const MAX_SEARCHES_PER_PLAN = 6;
/** Model name written into a dry run's report and file names. */
const DRY_MODEL = "scripted";

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

/** The planner's real dependencies, wired exactly as scripts/try-plan.ts does. Loaded only for a real run. */
async function realRunner(model: string | null): Promise<{ runner: CaseRunner; model: string }> {
  const [{ plannerTurn }, places, { addLegs }, routes, { fetchForecast }, { serverEnv }] = await Promise.all([
    import("@/lib/agent/model"),
    import("@/lib/places/client"),
    import("@/lib/plan/legs"),
    import("@/lib/routes/client"),
    import("@/lib/weather/client"),
    import("@/lib/env"),
  ]);
  // The override is passed in, never written to the environment.
  const modelTurn = plannerTurn(model ?? undefined);
  const runner: CaseRunner = {
    deps: () => ({ modelTurn, search: places.searchPlaces, resolve: places.resolveLocation, loadPrevious: async () => null, forecast: fetchForecast, now: () => new Date(), newId: randomUUID }),
    addRoutes: (plan, now) => addLegs(plan, routes.computeLeg, (day, time) => routes.departureFor(day, time, now, plan.timeZone)),
  };
  return { runner, model: model ?? activeModel(serverEnv()) };
}

/** Same lookup as scripts/acceptance.ts: asks Google for the id only. */
async function placeExists(id: string): Promise<boolean> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) throw new Error("GOOGLE_MAPS_SERVER_KEY missing");
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id" },
  });
  return res.ok;
}

async function verifyPlaces(run: RunRecord): Promise<PlaceVerification | null> {
  if (!run.plan) return null;
  const ids = planPlaceIds(run.plan);
  const exists = await Promise.all(ids.map((id) => placeExists(id).catch(() => false)));
  return { checked: ids.length, missing: ids.filter((_, i) => !exists[i]) };
}

function confirmRealRun(cases: readonly EvalCase[], options: EvalOptions): boolean {
  const plans = cases.length * options.trials;
  print(`A real run makes ${plans} plan requests against the paid APIs (${cases.length} cases, ${options.trials} ${options.trials === 1 ? "trial" : "trials"} each):`);
  print(`  up to ${plans * MAX_MODEL_TURNS_PER_PLAN} Claude calls and ${plans * MAX_SEARCHES_PER_PLAN} Google Places searches, plus location, weather and route lookups.`);
  if (options.yes) return true;
  print("Nothing was run. Add --yes to start, or --dry to rehearse without the APIs.");
  return false;
}

async function writeReports(scored: ScoredRun[], options: EvalOptions, meta: ReportMeta): Promise<string[]> {
  const aggregate = aggregateRuns(scored, options.prices);
  await mkdir(options.outDir, { recursive: true });
  // An earlier report with the same name stays; this one gets -2, -3, ...
  const taken = (name: string) => [".json", ".md"].some((ext) => existsSync(path.join(options.outDir, `${name}${ext}`)));
  const base = path.join(options.outDir, firstFreeName(reportBaseName(meta), taken));
  await writeFile(`${base}.json`, renderJson(scored, aggregate, meta), "utf8");
  await writeFile(`${base}.md`, renderMarkdown(scored, aggregate, meta), "utf8");
  print(`\n${renderSummary(aggregate, meta)}`);
  return [`${base}.json`, `${base}.md`];
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) return print(USAGE);
  const cases = selectCases(PLANNER_CASES, options);
  if (cases.length === 0) throw new UsageError("No cases selected");
  if (!options.dry && !confirmRealRun(cases, options)) {
    process.exitCode = EXIT_HARNESS_FAILED;
    return;
  }

  const { runner, model } = options.dry ? { runner: dryRunner(cases), model: options.model ?? DRY_MODEL } : await realRunner(options.model);
  const now = options.now ?? new Date();
  // Every case once per trial, kept together per case in the report.
  const jobs = cases.flatMap((evalCase) => Array.from({ length: options.trials }, (_, i) => ({ evalCase, trial: i + 1 })));
  const runs = await runCases(
    jobs.map((job) => job.evalCase),
    async (evalCase, index) => {
      const run = await runCase(evalCase, runner, now, jobs[index].trial);
      const verification = options.verifyPlaces && !options.dry ? await verifyPlaces(run) : null;
      print(`[${index + 1}/${jobs.length}] ${evalCase.id} (trial ${run.trial})  ${run.plan ? "plan" : run.errorCode}  ${(run.durationMs / MS_PER_SECOND).toFixed(1)}s`);
      return { ...run, verification };
    },
    options.concurrency,
  );

  const scored = runs.map((run, i) => ({ evalCase: jobs[i].evalCase, run, checks: scoreRun(jobs[i].evalCase, run) }));
  const meta: ReportMeta = { ranAt: new Date().toISOString(), nowIso: now.toISOString(), mode: options.dry ? "dry" : "real", prices: options.prices, model, trials: options.trials, label: options.label };
  const files = await writeReports(scored, options, meta);
  print(`Wrote ${files.join(" and ")}`);
}

main().catch((error: unknown) => {
  if (error instanceof UsageError) {
    process.stderr.write(`${error.message}\n\n${USAGE}`);
  } else {
    process.stderr.write(`Harness failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  }
  process.exit(EXIT_HARNESS_FAILED);
});
