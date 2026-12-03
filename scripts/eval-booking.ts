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
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ModelTurn } from "@/lib/agent/loop";
import { allowUrl } from "@/lib/booking/agent/guard";
import { BookingFailure, runBooking, type RunStats } from "@/lib/booking/agent/loop";
import { todayIso } from "@/lib/booking/practice/availability";
import type { BookingTask, PracticeState } from "@/lib/booking/types";
import { bookingCases, type BookingCase } from "@/lib/evals/booking-cases";
import { aggregateBookings, renderBookingMarkdown, scoreBooking, type BookingRun, type ScoredBooking } from "@/lib/evals/booking-score";
import type { TokenPrices } from "@/lib/evals/types";

const PORT = Number(process.env.EVAL_PORT) || 3100;
const ORIGIN = `http://localhost:${PORT}`;
const SERVER_READY_TIMEOUT_MS = 60_000;
const POLL_MS = 500;
const RUN_TIMEOUT_MS = 150_000;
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

function startServer(): ChildProcess {
  return spawn("npx", ["next", "start", "-p", String(PORT)], { env: { ...process.env, PRACTICE_SITES: "1", PLAN_FIXTURES: "1" }, stdio: "ignore" });
}

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + SERVER_READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${ORIGIN}/practice/calendar`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(`The app did not answer on ${ORIGIN}. Run "npm run build" first and make sure the port is free.`);
}

async function readState(runId: string): Promise<PracticeState | null> {
  try {
    const res = await fetch(`${ORIGIN}/api/practice/state?run=${encodeURIComponent(runId)}`);
    return res.ok ? ((await res.json()) as PracticeState) : null;
  } catch {
    return null;
  }
}

/** The loop does not return why a run was blocked, so the reason is read from the model's own report. */
function watchBlockedReason(turn: ModelTurn): { turn: ModelTurn; reason: () => string | null } {
  let reason: string | null = null;
  const wrapped: ModelTurn = async (messages, hooks, signal) => {
    const message = await turn(messages, hooks, signal);
    for (const block of message.content) {
      if (block.type === "tool_use" && block.name === "report_blocked") {
        const input = block.input as { reason?: unknown };
        if (typeof input.reason === "string") reason = input.reason;
      }
    }
    return message;
  };
  return { turn: wrapped, reason: () => reason };
}

interface Agent {
  modelTurn: ModelTurn;
  openSession: () => Promise<import("@/lib/booking/agent/browser").BrowserSession>;
}

async function runOne(c: BookingCase, agent: Agent): Promise<BookingRun> {
  const runId = `eval-${randomUUID().slice(0, 18)}`;
  const task: BookingTask = { site: c.site, runId, seed: c.seed, wish: c.wish, mode: "stop" };
  const watched = watchBlockedReason(agent.modelTurn);
  const started = Date.now();
  const base = { caseId: c.id, blockedReason: null as string | null, chosenTime: null as string | null };
  try {
    const result = await runBooking(task, () => undefined, { modelTurn: watched.turn, openSession: agent.openSession, origin: ORIGIN, now: () => new Date() }, AbortSignal.timeout(RUN_TIMEOUT_MS));
    const { outcome, chosen, summary, ...stats } = result;
    return { ...base, ...stats, outcome, errorCode: null, blockedReason: watched.reason(), chosenTime: chosen?.time ?? null, summary, state: await readState(runId) };
  } catch (error: unknown) {
    const stats = error instanceof BookingFailure && error.stats ? error.stats : { ...ZERO_STATS, durationMs: Date.now() - started };
    const code = error instanceof BookingFailure ? error.code : "internal";
    return { ...base, ...stats, outcome: "error", errorCode: code, summary: error instanceof Error ? error.message.slice(0, 200) : "unknown error", state: await readState(runId) };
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
  const [{ bookingTurn }, { openPlaywrightSession }, { serverEnv }] = await Promise.all([import("@/lib/booking/agent/model"), import("@/lib/booking/agent/playwrightSession"), import("@/lib/env")]);
  const agent: Agent = { modelTurn: bookingTurn(), openSession: () => openPlaywrightSession({ origin: ORIGIN, allowNavigation: (url) => allowUrl(url, ORIGIN) }) };
  const server = startServer();
  try {
    await waitForServer();
    const scored: ScoredBooking[] = [];
    for (const c of picked) {
      const run = await runOne(c, agent);
      const result = scoreBooking(c, run);
      scored.push(result);
      const failedChecks = result.checks.filter((x) => !x.pass).map((x) => `${x.check}: ${x.detail}`).join("; ");
      print(`${result.success ? "PASS" : "FAIL"}  ${c.id}  ${run.outcome}  ${run.turns} turns, ${Math.round(run.durationMs / 1000)} s${failedChecks ? `  [${failedChecks}]` : ""}`);
    }
    print("");
    print(await writeReports(scored, options, serverEnv().ANTHROPIC_MODEL));
  } finally {
    server.kill();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`eval-booking failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
