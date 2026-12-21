import type { PlanErrorCode } from "@/lib/plan/types";
import type { FetchedPlan } from "./client";
import type { OpenedPlan, PlanRun } from "./types";

/*
 * Picks up a run this page is not connected to: the page was closed and opened
 * again, or the connection broke. It asks the server until the run has ended.
 */

const ASK_EVERY_MS = 2_500;
/** A run takes 60 seconds at most. */
const MAX_ASKS = 30;
/** Answers without any trace of a run before it counts as lost. */
const MAX_EMPTY_ANSWERS = 2;

export type FollowResult = { kind: "done"; opened: OpenedPlan } | { kind: "failed"; code: PlanErrorCode } | { kind: "cancelled" };

export interface FollowOptions {
  /** Versions the page already has; a new one ends the wait. */
  knownIds: ReadonlySet<string>;
  /** The run to wait for. The server also remembers how an older one ended. */
  runId: string;
  ask: () => Promise<FetchedPlan>;
  onRun: (run: PlanRun) => void;
  signal: AbortSignal;
  wait?: (ms: number) => Promise<void>;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export async function followRun({ knownIds, runId, ask, onRun, signal, wait = sleep }: FollowOptions): Promise<FollowResult> {
  let asks = 0;
  let empty = 0;
  while (asks < MAX_ASKS) {
    const answer = await ask();
    if (signal.aborted) return { kind: "cancelled" };
    const isOffline = !answer.ok && answer.reason === "offline";
    // Without a connection there is nothing to count: the run goes on on the server.
    if (!isOffline) asks += 1;

    if (answer.ok) {
      if (answer.versions.some((v) => !knownIds.has(v.searchId))) return { kind: "done", opened: answer };
      const run = answer.run?.runId === runId ? answer.run : null;
      if (run?.status === "failed") return { kind: "failed", code: run.code ?? "internal" };
      if (run) onRun(run);
      else empty += 1;
    } else if (answer.reason === "missing") {
      empty += 1;
    }
    if (empty >= MAX_EMPTY_ANSWERS) return { kind: "failed", code: "internal" };
    await wait(ASK_EVERY_MS);
    if (signal.aborted) return { kind: "cancelled" };
  }
  return { kind: "failed", code: "timeout" };
}
