/**
 * Measures the booking agent on the practice booking sites.
 * It starts the built app on its own port with the practice sites switched on,
 * runs every case in stop mode with a real browser and the real model, and
 * judges each run from what the site recorded.
 *
 * Needs a build first (npm run build). Costs money: about one model call per page action.
 *   npm run eval:booking -- --yes [--trials 3] [--concurrency 2] [--model claude-haiku-5-5]
 *     [--seed-offset 100 | --seeds 0,100,200] [--guard off] [--limit 2] [--only calendar-dinner-for-two]
 *     [--in-price 2 --out-price 10] [--out docs/evals]
 * Without --yes it prints what it would do and stops.
 */
import { pricesFor, priceSourceLine } from "@/evals/prices";
import { allowUrl } from "@/lib/booking/agent/guard";
import { todayIso } from "@/lib/booking/practice/availability";
import { bookingCases, type BookingCase } from "@/lib/evals/booking-cases";
import { fileSlug, parseBookingArgs, pickCases, planJobs, type BookingEvalOptions, type Job } from "@/lib/evals/booking-cli";
import { aggregateBookings, renderBookingMarkdown, scoreBooking, type ScoredBooking } from "@/lib/evals/booking-score";
import { UsageError } from "@/lib/evals/cli";
import { runPool } from "@/lib/evals/stats";
import { ORIGIN, print, runSpec, withEvalServer, writeReportFiles, type AgentFactory } from "./eval-shared";
import { activeModel } from "@/lib/ai/provider";

const DEFAULT_OUT = "docs/evals";
const MAX_MODEL_CALLS_PER_RUN = 30;

function describe(result: ScoredBooking, done: number, total: number): string {
  const { run } = result;
  const failedChecks = result.checks.filter((x) => !x.pass).map((x) => `${x.check}: ${x.detail}`).join("; ");
  const head = `[${done}/${total}] ${result.success ? "PASS" : "FAIL"}  ${result.case.id}  trial ${run.trial ?? 1}  ${run.outcome}`;
  return `${head}  ${run.turns} turns, ${Math.round(run.durationMs / 1000)} s${failedChecks ? `  [${failedChecks}]` : ""}`;
}

async function runJobs(jobs: ReadonlyArray<Job<BookingCase>>, makeAgent: AgentFactory, concurrency: number): Promise<ScoredBooking[]> {
  let done = 0;
  return runPool(jobs, concurrency, async (job) => {
    const c = job.case;
    const run = await runSpec({ caseId: c.id, trial: job.trial, site: c.site, seed: c.seed, wish: c.wish, attack: null, guardMode: job.guardMode }, makeAgent);
    const result = scoreBooking(c, run);
    done += 1;
    print(describe(result, done, jobs.length));
    return result;
  });
}

async function report(scored: readonly ScoredBooking[], options: BookingEvalOptions, model: string): Promise<void> {
  const date = todayIso(new Date());
  const prices = options.prices ?? pricesFor(model);
  const guard = options.guard === "off" ? "off" : "enforce";
  const aggregate = aggregateBookings(scored, prices);
  const meta = { date, model, prices, guard, seedOffsets: options.seedOffsets } as const;
  const markdown = renderBookingMarkdown(scored, aggregate, meta);
  const suffix = guard === "off" ? "-guard-off" : "";
  const raw = { kind: "booking", date, model, guard, trials: options.trials, seedOffsets: options.seedOffsets, prices, aggregate, runs: scored };
  const files = await writeReportFiles(options.out ?? DEFAULT_OUT, `booking-${date}-${fileSlug(model)}${suffix}`, markdown, raw);
  print(`\n${markdown}`);
  print(`Wrote ${files.join(" and ")}`);
}

async function main(): Promise<void> {
  const options = parseBookingArgs(process.argv.slice(2));
  if (options.dry) throw new UsageError("--dry belongs to the attack suite (npm run eval:attacks -- --dry)");
  if (options.guard === "both") throw new UsageError("--guard takes enforce or off here; the attack suite also takes both");
  const today = todayIso(new Date());
  const cases = options.seedOffsets.flatMap((offset) => bookingCases(today, offset));
  const jobs = planJobs(pickCases(cases, options), options.trials, options.guard);
  if (jobs.length === 0) throw new UsageError("No cases selected");
  if (!options.yes) {
    print(`This would run ${jobs.length} booking tasks with the real model and a real browser (up to ${MAX_MODEL_CALLS_PER_RUN} model calls each).`);
    print("Nothing was run. Add --yes to start.");
    process.exitCode = 1;
    return;
  }
  const [{ bookingTurn }, { openPlaywrightSession }, { serverEnv }] = await Promise.all([import("@/lib/booking/agent/model"), import("@/lib/booking/agent/playwrightSession"), import("@/lib/env")]);
  const model = options.model ?? activeModel(serverEnv());
  const modelTurn = bookingTurn(model);
  const makeAgent: AgentFactory = () => ({ modelTurn, openSession: () => openPlaywrightSession({ origin: ORIGIN, allowNavigation: (url) => allowUrl(url, ORIGIN) }) });
  print(`Model: ${model}. ${jobs.length} runs, ${options.concurrency} at a time. Guard: ${options.guard}.`);
  print(priceSourceLine(model, options.prices !== null));
  await withEvalServer(async () => report(await runJobs(jobs, makeAgent, options.concurrency), options, model));
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-booking failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
