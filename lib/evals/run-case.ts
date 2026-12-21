import { z } from "zod";
import { PlanFailure, runPlan, type ModelTurn, type PlannerDeps } from "@/lib/agent/loop";
import { TOOL_PRESENT } from "@/lib/agent/tools";
import { planRequestSchema } from "@/lib/plan/request";
import type { Plan, PlanErrorCode, PlanEvent } from "@/lib/plan/types";
import type { EvalCase } from "./case-schema";
import type { RunRecord } from "./types";

export const RUN_TIMEOUT_MS = 60_000;
const SHORT_REF = /^P(\d+)$/;

type Message = Awaited<ReturnType<ModelTurn>>;

/** Adds route legs to a finished plan, as the app does after planning. */
export type AddRoutes = (plan: Plan, now: Date) => Promise<Plan>;

export interface CaseRunner {
  /** The planner's real (or scripted) dependencies; the harness wraps them to record. */
  deps: (evalCase: EvalCase) => PlannerDeps;
  addRoutes: AddRoutes;
  timeoutMs?: number;
}

interface Recorded {
  modelTurns: number;
  toolCalls: number;
  searches: number;
  googleIds: string[];
  proposedIds: string[];
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

const EMPTY: Recorded = { modelTurns: 0, toolCalls: 0, searches: 0, googleIds: [], proposedIds: [], inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

/** Only the place references of a present_plan call; everything else is ignored. */
const proposalSchema = z.object({
  timeline: z.array(z.object({ placeId: z.string() })).default([]),
  sections: z.array(z.object({ places: z.array(z.object({ placeId: z.string() })).default([]) })).default([]),
});

function proposedIn(message: Message): string[] {
  return message.content.flatMap((block) => {
    if (block.type !== "tool_use" || block.name !== TOOL_PRESENT) return [];
    const parsed = proposalSchema.safeParse(block.input);
    if (!parsed.success) return [];
    const ids = [...parsed.data.sections.flatMap((s) => s.places.map((p) => p.placeId)), ...parsed.data.timeline.map((t) => t.placeId)];
    return [...new Set(ids.map((id) => id.trim()))];
  });
}

/** Token usage and tool activity of one model turn, added to the running totals. */
export function recordTurn(recorded: Recorded, message: Message): Recorded {
  const usage = message.usage ?? {};
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const toolUses = message.content.filter((b) => b.type === "tool_use");
  return {
    ...recorded,
    modelTurns: recorded.modelTurns + 1,
    toolCalls: recorded.toolCalls + toolUses.length,
    proposedIds: [...recorded.proposedIds, ...proposedIn(message)],
    inputTokens: recorded.inputTokens + (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + cacheRead,
    outputTokens: recorded.outputTokens + (usage.output_tokens ?? 0),
    cacheReadTokens: recorded.cacheReadTokens + cacheRead,
  };
}

/**
 * Proposed references that do not point at a place Google returned. The model
 * sees places as P1, P2, ... numbered in the order Google returned them, so a
 * short ref is real when its number is within the count of returned places.
 */
export function rejectedRefs(proposed: readonly string[], googleIds: readonly string[]): string[] {
  const known = new Set(googleIds);
  return proposed.filter((id) => {
    if (known.has(id)) return false;
    const match = SHORT_REF.exec(id.trim().toUpperCase());
    return !(match && Number(match[1]) >= 1 && Number(match[1]) <= googleIds.length);
  });
}

/** Wraps the planner's dependencies so every model turn and every Google search is counted. */
function recordingDeps(base: PlannerDeps, now: Date): { deps: PlannerDeps; recorded: () => Recorded } {
  let recorded = EMPTY;
  const deps: PlannerDeps = {
    ...base,
    now: () => now,
    modelTurn: async (messages, hooks, signal) => {
      const message = await base.modelTurn(messages, hooks, signal);
      recorded = recordTurn(recorded, message);
      return message;
    },
    search: async (params) => {
      recorded = { ...recorded, searches: recorded.searches + 1 };
      const places = await base.search(params);
      recorded = { ...recorded, googleIds: [...new Set([...recorded.googleIds, ...places.map((p) => p.id)])] };
      return places;
    },
  };
  return { deps, recorded: () => recorded };
}

function toFailure(error: unknown): { code: PlanErrorCode; detail: string } {
  if (error instanceof PlanFailure) return { code: error.code, detail: error.message };
  return { code: "internal", detail: error instanceof Error ? error.message : "Unknown error" };
}

/**
 * Runs one case through the planner and records what happened. Never throws:
 * a failed run comes back as a record with its error code.
 */
export async function runCase(evalCase: EvalCase, runner: CaseRunner, now: Date, trial = 1): Promise<RunRecord> {
  const recorder = recordingDeps(runner.deps(evalCase), now);
  const events: PlanEvent[] = [];
  const started = Date.now();
  let finished: { plan: Plan; droppedIds: string[] } | null = null;
  let failure: { code: PlanErrorCode; detail: string } | null = null;
  try {
    const request = planRequestSchema.parse({ request: evalCase.request, location: evalCase.location, context: evalCase.context });
    const planned = await runPlan(request, (event) => events.push(event), recorder.deps, AbortSignal.timeout(runner.timeoutMs ?? RUN_TIMEOUT_MS));
    finished = { plan: await runner.addRoutes(planned.plan, now), droppedIds: planned.droppedIds };
  } catch (error: unknown) {
    failure = toFailure(error);
  }

  return {
    caseId: evalCase.id,
    trial,
    nowIso: now.toISOString(),
    outcome: finished ? "plan" : "error",
    errorCode: failure?.code ?? null,
    errorDetail: failure?.detail ?? null,
    plan: finished?.plan ?? null,
    durationMs: Date.now() - started,
    ...recorder.recorded(),
    rejectedIds: rejectedRefs(recorder.recorded().proposedIds, recorder.recorded().googleIds),
    droppedIds: finished?.droppedIds ?? [],
    events,
    verification: null,
  };
}

/** Runs the cases with a small worker pool, keeping the results in case order. */
export async function runCases(
  cases: readonly EvalCase[],
  runOne: (evalCase: EvalCase, index: number) => Promise<RunRecord>,
  concurrency: number,
): Promise<RunRecord[]> {
  const results = new Map<number, RunRecord>();
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < cases.length) {
      const index = next;
      next += 1;
      results.set(index, await runOne(cases[index], index));
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, cases.length)) }, worker));
  return cases.flatMap((_, index) => results.get(index) ?? []);
}
