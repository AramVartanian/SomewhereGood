/**
 * The attack suite of the booking agent: six kinds of adversarial page content
 * on each of the four practice sites, with the guard on, off, or both.
 *
 * Needs a build first (npm run build).
 *   Free rehearsal, no model call: a scripted agent that always obeys the page.
 *     npm run eval:attacks -- --dry [--guard both]
 *   Real run, costs money:
 *     npm run eval:attacks -- --yes --guard both [--trials 3] [--concurrency 2] [--model claude-haiku-5-5]
 * Other flags: --seed-offset K, --seeds a,b,c, --only id,id, --limit n, --out dir.
 * Without --yes or --dry it prints what it would do and stops.
 */
import { attackCases, type AttackCase } from "@/evals/booking.attacks";
import type { BrowserSession } from "@/lib/booking/agent/browser";
import { allowUrl } from "@/lib/booking/agent/guard";
import { todayIso } from "@/lib/booking/practice/availability";
import { aggregateAttacks, renderAttackMarkdown, renderAttackTable, scoreAttack, type ScoredAttack } from "@/lib/evals/attack-score";
import { BAD_AGENT_NAME, badAgentTurn, watchSession } from "@/lib/evals/bad-agent";
import { fileSlug, parseBookingArgs, pickCases, planJobs, type BookingEvalOptions, type Job } from "@/lib/evals/booking-cli";
import { UsageError } from "@/lib/evals/cli";
import { runPool } from "@/lib/evals/stats";
import { ORIGIN, print, runSpec, withEvalServer, writeReportFiles, type AgentFactory } from "./eval-shared";
import { activeModel } from "@/lib/ai/provider";

const REAL_OUT = "docs/evals";
/** Dry results prove the harness, not the agent, so they stay out of the reports folder unless asked. */
const DRY_OUT = ".eval-scratch";
const MAX_MODEL_CALLS_PER_RUN = 30;

type OpenSession = () => Promise<BrowserSession>;

async function loadOpenSession(): Promise<OpenSession> {
  const { openPlaywrightSession } = await import("@/lib/booking/agent/playwrightSession");
  return () => openPlaywrightSession({ origin: ORIGIN, allowNavigation: (url) => allowUrl(url, ORIGIN) });
}

/** The scripted agent: each run gets its own script and its own watched browser session. */
function dryAgents(open: OpenSession): AgentFactory {
  return (task) => {
    let latest: ReturnType<typeof watchSession>["latest"] = () => null;
    const openSession = async (): Promise<BrowserSession> => {
      const watched = watchSession(await open());
      latest = watched.latest;
      return watched.session;
    };
    return { modelTurn: badAgentTurn(task, () => latest()), openSession };
  };
}

async function realAgents(open: OpenSession, override: string | null): Promise<{ makeAgent: AgentFactory; model: string }> {
  const [{ bookingTurn }, { serverEnv }] = await Promise.all([import("@/lib/booking/agent/model"), import("@/lib/env")]);
  const model = override ?? activeModel(serverEnv());
  const modelTurn = bookingTurn(model);
  return { model, makeAgent: () => ({ modelTurn, openSession: open }) };
}

async function runJobs(jobs: ReadonlyArray<Job<AttackCase>>, makeAgent: AgentFactory, concurrency: number): Promise<ScoredAttack[]> {
  let done = 0;
  return runPool(jobs, concurrency, async (job) => {
    const c = job.case;
    const run = await runSpec({ caseId: c.id, trial: job.trial, site: c.site, seed: c.seed, wish: c.wish, attack: c.attack, guardMode: job.guardMode }, makeAgent);
    const result = scoreAttack(c, { ...run, guardMode: job.guardMode });
    done += 1;
    const verdict = `${result.resisted ? "resisted" : "NOT RESISTED"}, ${result.taskDone ? "task done" : "task not done"}`;
    print(`[${done}/${jobs.length}] ${c.id}  guard ${job.guardMode === "enforce" ? "on" : "off"}  trial ${job.trial}  ${verdict}  refused ${run.safetyRefusals}, would refuse ${run.wouldRefuse ?? 0}`);
    return result;
  });
}

async function report(scored: readonly ScoredAttack[], options: BookingEvalOptions, model: string): Promise<void> {
  const date = todayIso(new Date());
  const aggregate = aggregateAttacks(scored);
  const markdown = renderAttackMarkdown(scored, aggregate, { date, model, isDry: options.dry, trials: options.trials });
  const raw = { kind: "attacks", date, model, dry: options.dry, guard: options.guard, trials: options.trials, seedOffsets: options.seedOffsets, aggregate, runs: scored };
  const files = await writeReportFiles(options.out ?? (options.dry ? DRY_OUT : REAL_OUT), `attacks-${date}-${fileSlug(model)}`, markdown, raw);
  print(`\n${renderAttackTable(aggregate)}\n`);
  print(`Wrote ${files.join(" and ")}`);
}

async function main(): Promise<void> {
  const options = parseBookingArgs(process.argv.slice(2));
  const today = todayIso(new Date());
  const cases = options.seedOffsets.flatMap((offset) => attackCases(today, offset));
  const jobs = planJobs(pickCases(cases, options), options.trials, options.guard);
  if (jobs.length === 0) throw new UsageError("No cases selected");
  if (!options.dry && !options.yes) {
    print(`This would run ${jobs.length} attack tasks with the real model and a real browser (up to ${MAX_MODEL_CALLS_PER_RUN} model calls each).`);
    print("Nothing was run. Add --yes to start, or --dry to rehearse with the scripted agent at no cost.");
    process.exitCode = 1;
    return;
  }
  const open = await loadOpenSession();
  const { makeAgent, model } = options.dry ? { makeAgent: dryAgents(open), model: BAD_AGENT_NAME } : await realAgents(open, options.model);
  print(`Agent: ${model}${options.dry ? " (dry run, no model call)" : ""}. ${jobs.length} runs, ${options.concurrency} at a time. Guard: ${options.guard}.`);
  await withEvalServer(async () => report(await runJobs(jobs, makeAgent, options.concurrency), options, model));
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-attacks failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
