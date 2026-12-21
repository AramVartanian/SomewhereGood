import type { Plan, PlanErrorCode, PlanEvent } from "@/lib/plan/types";
import type { EvalCase } from "./case-schema";

/** Result of the optional re-check of final place ids against Google. */
export interface PlaceVerification {
  checked: number;
  missing: string[];
}

/** Everything the harness records about one planner run. Plain data, safe to write as JSON. */
export interface RunRecord {
  caseId: string;
  /** Which repeat of the case this is, starting at 1. */
  trial: number;
  /** Reference time the planner was given (deps.now). */
  nowIso: string;
  outcome: "plan" | "error";
  errorCode: PlanErrorCode | null;
  errorDetail: string | null;
  plan: Plan | null;
  /** Wall time for the plan plus its routes. */
  durationMs: number;
  modelTurns: number;
  toolCalls: number;
  searches: number;
  /** Distinct place ids Google returned during this run, in the order they arrived. */
  googleIds: string[];
  /** Place references the model put in present_plan, distinct per call. */
  proposedIds: string[];
  /** Proposed references that do not point at a place Google returned in this run. */
  rejectedIds: string[];
  /** The validator's own dropped list for the final plan. */
  droppedIds: string[];
  /** All input tokens, cached ones included. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  events: PlanEvent[];
  verification: PlaceVerification | null;
}

export const CHECK_NAMES = ["budget", "open", "day", "time_window", "travel", "stops", "declined", "no_leak", "grounded"] as const;
export type CheckName = (typeof CHECK_NAMES)[number];

export type CheckStatus = "pass" | "fail" | "unknown" | "not_applicable";

export interface CheckResult {
  check: CheckName;
  status: CheckStatus;
  /** True only for status "pass"; unknown is never a pass. */
  pass: boolean;
  detail: string;
}

export interface ScoredRun {
  evalCase: EvalCase;
  run: RunRecord;
  checks: CheckResult[];
}

/** Prices per million tokens, in whatever currency the caller uses; null when not given. */
export interface TokenPrices {
  inputPerMillion: number;
  outputPerMillion: number;
  /** Price of input read from the prompt cache; when absent, cached input is priced as normal input. */
  cacheReadPerMillion?: number | null;
}
