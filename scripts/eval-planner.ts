/**
 * Measures the planner against the cases in evals/planner.cases.ts.
 * Dry run (no network, no keys):
 *   npx tsx --conditions=react-server scripts/eval-planner.ts --dry --out <dir>
 * Real run (costs money: Claude, Google Places, Routes and Weather; reads keys from .env.local):
 *   npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/eval-planner.ts --yes
 * See docs/evals/README.md for what the numbers mean.
 */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PLANNER_CASES } from "@/evals/planner.cases";
import type { EvalCase } from "@/lib/evals/case-schema";
import { parseArgs, selectCases, USAGE, UsageError, type EvalOptions } from "@/lib/evals/cli";
import { dryRunner } from "@/lib/evals/dry-run";
import { aggregateRuns } from "@/lib/evals/planner-aggregate";
import { planPlaceIds, scoreRun } from "@/lib/evals/planner-score";
import { renderJson, renderMarkdown, renderSummary, type ReportMeta } from "@/lib/evals/report";
import { runCase, runCases, type CaseRunner } from "@/lib/evals/run-case";
import type { PlaceVerification, RunRecord, ScoredRun } from "@/lib/evals/types";

const EXIT_HARNESS_FAILED = 1;
const MS_PER_SECOND = 1_000;
/** Upper bounds per plan, from the planner's own limits (lib/agent/loop.ts and tools.ts). */
const MAX_MODEL_TURNS_PER_PLAN = 6;
const MAX_SEARCHES_PER_PLAN = 6;

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

/** The planner's real dependencies, wired exactly as scripts/try-plan.ts does. Loaded only for a real run. */
async function realRunner(): Promise<CaseRunner> {
  const [{ anthropicTurn }, places, { addLegs }, routes, { fetchForecast }] = await Promise.all([
    import("@/lib/agent/model"),
    import("@/lib/places/client"),
    import("@/lib/plan/legs"),
    import("@/lib/routes/client"),
    import("@/lib/weather/client"),
  ]);
  const modelTurn = anthropicTurn();
  return {
    deps: () => ({ modelTurn, search: places.searchPlaces, resolve: places.resolveLocation, loadPrevious: async () => null, forecast: fetchForecast, now: () => new Date(), newId: randomUUID }),
    addRoutes: (plan, now) => addLegs(plan, routes.computeLeg, (day, time) => routes.departureFor(day, time, now)),
  };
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
  print(`A real run makes ${cases.length} plan requests against the paid APIs:`);
  print(`  up to ${cases.length * MAX_MODEL_TURNS_PER_PLAN} Claude calls and ${cases.length * MAX_SEARCHES_PER_PLAN} Google Places searches, plus location, weather and route lookups.`);
  if (options.yes) return true;
  print("Nothing was run. Add --yes to start, or --dry to rehearse without the APIs.");
  return false;
}

async function writeReports(scored: ScoredRun[], options: EvalOptions, meta: ReportMeta): Promise<string[]> {
  const aggregate = aggregateRuns(scored, options.prices);
  const base = path.join(options.outDir, `planner-${meta.ranAt.slice(0, 10)}`);
  await mkdir(options.outDir, { recursive: true });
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

  const runner = options.dry ? dryRunner(cases) : await realRunner();
  const now = options.now ?? new Date();
  const runs = await runCases(
    cases,
    async (evalCase, index) => {
      const run = await runCase(evalCase, runner, now);
      const verification = options.verifyPlaces && !options.dry ? await verifyPlaces(run) : null;
      print(`[${index + 1}/${cases.length}] ${evalCase.id}  ${run.plan ? "plan" : run.errorCode}  ${(run.durationMs / MS_PER_SECOND).toFixed(1)}s`);
      return { ...run, verification };
    },
    options.concurrency,
  );

  const scored = runs.map((run, i) => ({ evalCase: cases[i], run, checks: scoreRun(cases[i], run) }));
  const model = options.dry ? "scripted planner" : (await import("@/lib/env")).serverEnv().ANTHROPIC_MODEL;
  const meta: ReportMeta = { ranAt: new Date().toISOString(), nowIso: now.toISOString(), mode: options.dry ? "dry" : "real", model, prices: options.prices };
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
