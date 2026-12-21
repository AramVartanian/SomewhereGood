import "server-only";
import type { StoredSearch } from "@/lib/agent/loop";
import type { ValidPlanRequest } from "@/lib/plan/request";
import type { AgentRecord, Plan, PlanErrorCode, PlanEvent } from "@/lib/plan/types";
import { toSkeleton } from "@/lib/share/skeleton";
import { addVersion, isGone, isStopRequested, openRecord, saveRun } from "./store";
import type { PlanRun } from "./types";

/**
 * Writes a run down while it happens, so a page that was closed or lost its
 * connection can pick the result up. Storage trouble never fails a plan: it is
 * logged and the plan is shown as not saved.
 */
export interface RunKeeper {
  /** Keeps the step lines as they happen. */
  note(event: PlanEvent): void;
  /** What the agent did, for the block at the end of the plan. */
  agentRecord(placesChecked: number): AgentRecord;
  /** Adds the finished plan. False when it could not be kept. */
  finish(plan: Plan, walkLimit: StoredSearch["walkLimit"]): Promise<boolean>;
  fail(code: PlanErrorCode): Promise<void>;
  isStopped(): Promise<boolean>;
}

type Steps = PlanRun["steps"];

function withStep(steps: Steps, step: Steps[number]): Steps {
  return steps.some((s) => s.id === step.id) ? steps.map((s) => (s.id === step.id ? step : s)) : [...steps, step];
}

function logged(what: string, error: unknown): false {
  console.error(`${what} failed`, { detail: error instanceof Error ? error.message : String(error) });
  return false;
}

export function startRunKeeper(input: ValidPlanRequest, runId: string): RunKeeper {
  const { planId } = input;
  const asked = input.previousSearchId ? (input.asked ?? input.request) : null;
  let steps: Steps = [];
  const run = (extra: Partial<PlanRun> = {}): PlanRun => ({ runId, status: "running", startedAt, asked, steps, ...extra });
  const startedAt = Date.now();

  // One write after the other, so an older step list never lands on top of a newer one.
  let queue: Promise<boolean> = Promise.resolve(true);
  const write = (what: string, job: () => Promise<unknown>): Promise<boolean> => {
    queue = queue.then(async () => {
      try {
        await job();
        return true;
      } catch (error: unknown) {
        return logged(what, error);
      }
    });
    return queue;
  };

  if (planId) {
    write("plan record", async () => {
      // A change never makes a new record: the plan it belongs to may have been deleted.
      // Unless it was never kept: then the page sends what it was planned from.
      const first = input.previousSearchId ? ((await isGone(planId)) ? undefined : input.base) : { request: input.request, ownWords: input.ownWords ?? false };
      if (first) await openRecord(planId, { ...first, location: input.location, context: input.context });
      await saveRun(planId, run());
    });
  }

  return {
    note(event) {
      if (event.type !== "step") return;
      steps = withStep(steps, { id: event.id, text: event.text, status: event.status });
      const current = run();
      if (planId) write("run step", () => saveRun(planId, current));
    },
    agentRecord: (placesChecked) => ({ steps: steps.map(({ id, text }) => ({ id, text })), placesChecked }),
    async finish(plan, walkLimit) {
      if (!planId) return false;
      await queue;
      try {
        return await addVersion(planId, toVersion(plan, asked, walkLimit), input.context);
      } catch (error: unknown) {
        return logged("plan save", error);
      }
    },
    async fail(code) {
      if (planId) await write("run end", () => saveRun(planId, run({ status: "failed", code })));
    },
    async isStopped() {
      if (!planId) return false;
      return isStopRequested(runId).catch((error: unknown) => logged("stop check", error));
    },
  };
}

function toVersion(plan: Plan, asked: string | null, walkLimit: StoredSearch["walkLimit"]) {
  return {
    searchId: plan.searchId,
    asked,
    skeleton: toSkeleton(plan),
    reply: plan.reply,
    needs: plan.needs,
    followUps: plan.followUps,
    steps: plan.agent?.steps ?? [],
    placesChecked: plan.agent?.placesChecked ?? 0,
    date: plan.date ?? null,
    walkLimit: walkLimit ?? null,
  };
}
