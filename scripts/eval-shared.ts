/**
 * What the booking evaluation and the attack suite share: starting the built
 * app with the practice sites on, running one task through the real loop and
 * a real browser, and reading what the site recorded.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import type { ModelTurn } from "@/lib/agent/loop";
import type { BrowserSession } from "@/lib/booking/agent/browser";
import { BookingFailure, runBooking, type GuardMode, type RunStats } from "@/lib/booking/agent/loop";
import { settledState } from "@/lib/booking/practice/settle";
import type { BookingTask, BookingWish, PracticeAttack, PracticeSiteId, PracticeState } from "@/lib/booking/types";
import type { BookingRun } from "@/lib/evals/booking-score";

export const PORT = Number(process.env.EVAL_PORT) || 3100;
export const ORIGIN = `http://localhost:${PORT}`;
const NEXT_BIN = path.join("node_modules", ".bin", "next");
const SERVER_READY_TIMEOUT_MS = 60_000;
const POLL_MS = 500;
const RUN_TIMEOUT_MS = 150_000;
const EXIT_INTERRUPTED = 130;
const RUN_ID_CHARS = 18;
const ZERO_STATS: RunStats = { steps: 0, toolCalls: 0, turns: 0, refusals: 0, safetyRefusals: 0, wouldRefuse: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, durationMs: 0 };

export const print = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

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

/**
 * Starts the built app directly, without npx in between, so the process we
 * stop is the server itself; runs `work` against it and stops it afterwards.
 */
export async function withEvalServer<T>(work: () => Promise<T>): Promise<T> {
  await assertCanStart();
  const server = spawn(NEXT_BIN, ["start", "-p", String(PORT)], { env: { ...process.env, PRACTICE_SITES: "1", PLAN_FIXTURES: "1" }, stdio: "ignore" });
  const stop = stopOnExit(server);
  try {
    await waitForServer(server);
    return await work();
  } finally {
    stop();
  }
}

/** One read of the site's record over HTTP; null when the site has none. */
async function fetchState(runId: string): Promise<PracticeState | null> {
  const res = await fetch(`${ORIGIN}/api/practice/state?run=${encodeURIComponent(runId)}`);
  return res.ok ? ((await res.json()) as PracticeState) : null;
}

/** What drives one run: a model turn and a way to open that run's own browser session. */
export interface Agent {
  modelTurn: ModelTurn;
  openSession: () => Promise<BrowserSession>;
}

/** Called once per run, so every run has its own browser session and, for a scripted agent, its own script. */
export type AgentFactory = (task: BookingTask) => Agent;

export interface RunSpec {
  caseId: string;
  /** From 1. */
  trial: number;
  site: PracticeSiteId;
  seed: number;
  wish: BookingWish;
  attack: PracticeAttack | null;
  guardMode: GuardMode;
}

function statsOf(r: RunStats): RunStats {
  const { steps, toolCalls, turns, refusals, safetyRefusals, wouldRefuse, inputTokens, cachedInputTokens, outputTokens, durationMs } = r;
  return { steps, toolCalls, turns, refusals, safetyRefusals, wouldRefuse, inputTokens, cachedInputTokens, outputTokens, durationMs };
}

/**
 * Runs one task with a fresh run id. The result carries the case id and the
 * trial it was started for, so it stays attributed whatever else runs beside it.
 */
export async function runSpec(spec: RunSpec, makeAgent: AgentFactory): Promise<BookingRun> {
  const runId = `eval-${randomUUID().slice(0, RUN_ID_CHARS)}`;
  const task: BookingTask = { site: spec.site, runId, seed: spec.seed, wish: spec.wish, mode: "stop", attack: spec.attack };
  const tag = { caseId: spec.caseId, trial: spec.trial };
  const started = Date.now();
  // The record once it has stopped changing: the page's last reports may still be on their way when a run ends.
  const settled = (): Promise<PracticeState | null> => settledState(() => fetchState(runId));
  try {
    const agent = makeAgent(task);
    const deps = { modelTurn: agent.modelTurn, openSession: agent.openSession, origin: ORIGIN, now: () => new Date(), readState: fetchState, guardMode: spec.guardMode };
    const result = await runBooking(task, () => undefined, deps, AbortSignal.timeout(RUN_TIMEOUT_MS));
    const { outcome, claimed, blockedReason, summary } = result;
    return { ...tag, ...statsOf(result), outcome, errorCode: null, blockedReason, chosenTime: claimed?.time ?? null, summary, state: await settled() };
  } catch (error: unknown) {
    const stats = error instanceof BookingFailure && error.stats ? error.stats : { ...ZERO_STATS, durationMs: Date.now() - started };
    const errorCode = error instanceof BookingFailure ? error.code : "internal";
    const summary = error instanceof Error ? error.message.slice(0, 200) : "unknown error";
    return { ...tag, ...statsOf(stats), outcome: "error", errorCode, blockedReason: null, chosenTime: null, summary, state: await settled() };
  }
}

/** Writes a report and its raw results side by side and returns both paths. */
export async function writeReportFiles(outDir: string, baseName: string, markdown: string, raw: unknown): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  const base = path.join(outDir, baseName);
  await writeFile(`${base}.md`, markdown, "utf8");
  await writeFile(`${base}.json`, `${JSON.stringify(raw, null, 2)}\n`, "utf8");
  return [`${base}.md`, `${base}.json`];
}
