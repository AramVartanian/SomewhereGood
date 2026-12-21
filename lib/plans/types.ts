import type { FollowUp, Plan, PlanContext, PlanErrorCode, StepStatus } from "@/lib/plan/types";
import type { ShareSkeleton } from "@/lib/share/types";

/** Shared with the client: no server imports. */

/** One finished run as it is kept: our own text and Google place ids, nothing Google returned. */
export interface StoredVersion {
  searchId: string;
  /** What the visitor asked for with this change, as the chat shows it; null for the first version. */
  asked: string | null;
  skeleton: ShareSkeleton;
  reply: string;
  needs: string[];
  followUps: FollowUp[];
  steps: { id: string; text: string }[];
  placesChecked: number;
  /** The day the plan is for, yyyy-mm-dd. */
  date?: string | null;
  /** Walking limit in words that was in force, so a later change still respects it. */
  walkLimit?: { kind: "minutes"; minutes: number } | { kind: "vague" } | null;
}

/** A plan as the server keeps it. Only runs write it; see PlanPrefs for what the visitor sets. */
export interface StoredPlan {
  version: 1;
  request: string;
  /** True when the visitor typed the request, false for a sentence built from taps. */
  ownWords: boolean;
  location: string;
  context: PlanContext;
  versions: StoredVersion[];
}

/** What the visitor sets on a plan, kept apart so a running update never overwrites it. */
export interface PlanPrefs {
  /** Saved by the visitor: kept for a year instead of 30 days. */
  kept: boolean;
  /** Place ids the visitor said they booked. */
  booked: string[];
}

export interface PlanRun {
  runId: string;
  status: "running" | "failed";
  startedAt: number;
  /** What the visitor asked for with this run; null for the first one. */
  asked: string | null;
  steps: { id: string; text: string; status: StepStatus }[];
  code?: PlanErrorCode;
}

/** A version as the page gets it. `plan` is filled only for the version that was asked for. */
export interface OpenedVersion {
  searchId: string;
  title: string;
  dayName: string;
  asked: string | null;
  reply: string;
  followUps: FollowUp[];
  plan: Plan | null;
}

export interface OpenedPlan {
  ok: true;
  request: string;
  ownWords: boolean;
  location: string;
  context: PlanContext;
  prefs: PlanPrefs;
  run: PlanRun | null;
  versions: OpenedVersion[];
}

export type PlanProblem = "missing" | "limited" | "bad_request" | "unavailable";
export type OpenPlanResponse = OpenedPlan | { ok: false; reason: PlanProblem };

export const NO_PREFS: PlanPrefs = { kept: false, booked: [] };
