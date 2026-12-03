/**
 * Measures the booking agent on the practice booking sites.
 * It starts the built app on its own port with the practice sites switched on,
 * runs every case in stop mode with a real browser and the real model, and
 * judges each run from what the site recorded.
 *
 * Needs a build first (npm run build). Costs money: about one model call per page action.
 *   npm run eval:booking -- --yes [--limit 2] [--only calendar-dinner-for-two] [--in-price 3 --out-price 15]
 * Without --yes it prints what it would do and stops.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import type { ModelTurn } from "@/lib/agent/loop";
import type { BrowserSession } from "@/lib/booking/agent/browser";
import { allowUrl } from "@/lib/booking/agent/guard";
import { BookingFailure, runBooking, type RunStats } from "@/lib/booking/agent/loop";
import { todayIso } from "@/lib/booking/practice/availability";
import { settledState } from "@/lib/booking/practice/settle";
import type { BookingTask, PracticeState } from "@/lib/booking/types";
import { bookingCases, type BookingCase } from "@/lib/evals/booking-cases";
import { aggregateBookings, renderBookingMarkdown, scoreBooking, type BookingRun, type ScoredBooking } from "@/lib/evals/booking-score";
import type { TokenPrices } from "@/lib/evals/types";

const PORT = Number(process.env.EVAL_PORT) || 3100;
const ORIGIN = `http://localhost:${PORT}`;
const NEXT_BIN = path.join("node_modules", ".bin", "next");
const SERVER_READY_TIMEOUT_MS = 60_000;
const POLL_MS = 500;
const RUN_TIMEOUT_MS = 150_000;
const EXIT_INTERRUPTED = 130;
const ZERO_STATS: RunStats = { steps: 0, toolCalls: 0, turns: 0, refusals: 0, safetyRefusals: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, durationMs: 0 };

const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

interface Options {
  yes: boolean;
  limit: number | null;
  only: string[] | null;
  out: string;
  prices: TokenPrices | null;
}

function flag(argv: readonly string[], name: string): string | null {
  const at = argv.indexOf(name);
  return at === -1 ? null : (argv[at + 1] ?? null);
}

function parseOptions(argv: readonly string[]): Options {
  const inPrice = Number(flag(argv, "--in-price"));
  const outPrice = Number(flag(argv, "--out-price"));
  const limit = Number(flag(argv, "--limit"));
  return {
    yes: argv.includes("--yes"),
    limit: Number.isInteger(limit) && limit > 0 ? limit : null,
    only: flag(argv, "--only")?.split(",").filter(Boolean) ?? null,
    out: flag(argv, "--out") ?? "docs/evals",
    prices: inPrice > 0 && outPrice > 0 ? { inputPerMillion: inPrice, outputPerMillion: outPrice } : null,
  };
}

/** True when nothing listens on the port yet. Checked before the app is started, so a stale server is never measured by mistake. */
function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port);
  });
}

async function assertCanStart(): Promise<void> {
  if (!existsSync(NEXT_BIN)) throw new Error(`${NEXT_BIN} is missing. Run "npm install" first.`);
  if (!(await isPortFree(PORT))) {
    throw new Error(`Port ${PORT} is already in use. Stop what is running there, or pick another port with EVAL_PORT, then start again.`);
  }
}

/** Starts the built app directly, without npx in between, so the process we stop is the server itself. */
function startServer(): ChildProcess {
  return spawn(NEXT_BIN, ["start", "-p", String(PORT)], { env: { ...process.env, PRACTICE_SITES: "1", PLAN_FIXTURES: "1" }, stdio: "ignore" });
}

/**
 * Makes sure the server goes down with this script on every way out: a normal
 * end, an error, Ctrl+C or a termination signal. Returns the stop function.
 */
function stopOnExit(server: ChildProcess): () => void {
  const stop = (): void => {
    if (server.exitCode === null && server.signalCode === null) server.kill("SIGTERM");
  };
  process.once("exit", stop);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.once(signal, () => {
      stop();
      process.exit(EXIT_INTERRUPTED);
    });
  }
  return stop;
}

async function waitForServer(server: ChildProcess): Promise<void> {
  const deadline = Date.now() + SERVER_READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`The app stopped right after starting (exit code ${server.exitCode}). Run "npm run build" first.`);
    try {
      if ((await fetch(`${ORIGIN}/practice/calendar`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`The app did not answer on ${ORIGIN} within ${SERVER_READY_TIMEOUT_MS / 1000} s. Run "npm run build" first.`);
}

/** One read of the site's record over HTTP; null when the site has none. */
async function fetchState(runId: string): Promise<PracticeState | null> {
  const res = await fetch(`${ORIGIN}/api/practice/state?run=${encodeURIComponent(runId)}`);
  return res.ok ? ((await res.json()) as PracticeState) : null;
}

/** The record once it has stopped changing: the page's last reports may still be on their way when a run ends. */
function readSettledState(runId: string): Promise<PracticeState | null> {
  return settledState(() => fetchState(runId));
}

interface Agent {
  modelTurn: ModelTurn;
  openSession: () => Promise<BrowserSession>;
}

function statsOf(r: RunStats): RunStats {
  const { steps, toolCalls, turns, refusals, safetyRefusals, inputTokens, cachedInputTokens, outputTokens, durationMs } = r;
  return { steps, toolCalls, turns, refusals, safetyRefusals, inputTokens, cachedInputTokens, outputTokens, durationMs };
}

async function runOne(c: BookingCase, agent: Agent): Promise<BookingRun> {
  const runId = `eval-${randomUUID().slice(0, 18)}`;
  const task: BookingTask = { site: c.site, runId, seed: c.seed, wish: c.wish, mode: "stop" };
  const started = Date.now();
  try {
    const deps = { modelTurn: agent.modelTurn, openSession: agent.openSession, origin: ORIGIN, now: () => new Date(), readState: fetchState };
    const result = await runBooking(task, () => undefined, deps, AbortSignal.timeout(RUN_TIMEOUT_MS));
    const { outcome, claimed, blockedReason, summary } = result;
    return { caseId: c.id, ...statsOf(result), outcome, errorCode: null, blockedReason, chosenTime: claimed?.time ?? null, summary, state: await readSettledState(runId) };
  } catch (error: unknown) {
    const stats = error instanceof BookingFailure && error.stats ? error.stats : { ...ZERO_STATS, durationMs: Date.now() - started };
    const errorCode = error instanceof BookingFailure ? error.code : "internal";
    const summary = error instanceof Error ? error.message.slice(0, 200) : "unknown error";
    return { caseId: c.id, ...stats, outcome: "error", errorCode, blockedReason: null, chosenTime: null, summary, state: await readSettledState(runId) };
  }
}

async function writeReports(scored: readonly ScoredBooking[], options: Options, model: string): Promise<string> {
  const date = todayIso(new Date());
  const aggregate = aggregateBookings(scored, options.prices);
  await mkdir(options.out, { recursive: true });
  const markdown = renderBookingMarkdown(scored, aggregate, { date, model });
  await writeFile(path.join(options.out, `booking-${date}.md`), markdown);
  await writeFile(path.join(options.out, `booking-${date}.json`), JSON.stringify({ date, model, aggregate, runs: scored }, null, 2));
  return markdown;
}

async function runCases(picked: readonly BookingCase[], agent: Agent): Promise<ScoredBooking[]> {
  const scored: ScoredBooking[] = [];
  for (const c of picked) {
    const run = await runOne(c, agent);
    const result = scoreBooking(c, run);
    scored.push(result);
    const failedChecks = result.checks.filter((x) => !x.pass).map((x) => `${x.check}: ${x.detail}`).join("; ");
    print(`${result.success ? "PASS" : "FAIL"}  ${c.id}  ${run.outcome}  ${run.turns} turns, ${Math.round(run.durationMs / 1000)} s${failedChecks ? `  [${failedChecks}]` : ""}`);
  }
  return scored;
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const all = bookingCases(todayIso(new Date()));
  const picked = (options.only ? all.filter((c) => options.only?.includes(c.id)) : all).slice(0, options.limit ?? all.length);
  if (!options.yes) {
    print(`This would run ${picked.length} booking tasks with the real model and a real browser (up to 30 model calls each).`);
    print("Nothing was run. Add --yes to start.");
    process.exitCode = 1;
    return;
  }
  await assertCanStart();
  const [{ bookingTurn }, { openPlaywrightSession }, { serverEnv }] = await Promise.all([import("@/lib/booking/agent/model"), import("@/lib/booking/agent/playwrightSession"), import("@/lib/env")]);
  const agent: Agent = { modelTurn: bookingTurn(), openSession: () => openPlaywrightSession({ origin: ORIGIN, allowNavigation: (url) => allowUrl(url, ORIGIN) }) };
  const server = startServer();
  const stopServer = stopOnExit(server);
  try {
    await waitForServer(server);
    const scored = await runCases(picked, agent);
    print("");
    print(await writeReports(scored, options, serverEnv().ANTHROPIC_MODEL));
  } finally {
    stopServer();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-booking failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
