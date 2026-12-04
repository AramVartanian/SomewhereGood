import { inventedIds } from "./planner-score";
import { CHECK_NAMES, type CheckName, type CheckStatus, type RunRecord, type ScoredRun, type TokenPrices } from "./types";

const TOKENS_PER_MILLION = 1_000_000;
const MEDIAN = 0.5;
const P90 = 0.9;
const DECLINE_CODE = "off_topic";
/** Normal quantile for a two-sided 95% interval. */
const Z_95 = 1.96;

export interface Interval {
  low: number;
  high: number;
}

export interface CheckTally {
  pass: number;
  fail: number;
  unknown: number;
  notApplicable: number;
  /** pass + fail: runs where the check could be decided. */
  applicable: number;
  /** pass / applicable; null when nothing was applicable. */
  rate: number | null;
  /** 95% Wilson interval around the rate; null when nothing was applicable. */
  interval: Interval | null;
}

/** How one case did over all its trials. */
export interface CaseReliability {
  caseId: string;
  trials: number;
  /** Trials in which no check failed. */
  cleanTrials: number;
  /** True when no check failed in any trial. Unknown checks do not count as failures and are listed apart. */
  allPassed: boolean;
  /** Checks that failed, with the number of trials they failed in. */
  failed: { check: CheckName; trials: number }[];
  /** Checks that could not be decided in at least one trial. */
  unknown: CheckName[];
}

export interface Spread {
  count: number;
  median: number | null;
  p90: number | null;
}

export interface DeclineStats {
  /** Runs where declining or planning matched what the case expects. A run that errored is never correct. */
  correct: number;
  total: number;
  /** correct / total, so a run that errored counts against it. */
  accuracy: number | null;
  /** Runs that ended with an error other than a decline (timeout and so on): neither a correct decline nor a correct plan. */
  errored: number;
  expectedDeclines: number;
  caughtDeclines: number;
  /** Case ids that should have been planned but were declined. */
  falseDeclines: string[];
  /** Case ids that should have been declined but were planned instead. A run that errored is counted under errored. */
  missedDeclines: string[];
}

export interface Aggregate {
  runs: number;
  plans: number;
  /** One entry per case, in the order the cases first appear. */
  cases: CaseReliability[];
  constraints: { overall: CheckTally; perCheck: Record<CheckName, CheckTally> };
  rejected: { proposed: number; rejected: number; rate: number | null };
  /** Place ids in final plans that Google did not return in that run. Must be 0. */
  inventedInPlans: number;
  decline: DeclineStats;
  /** Spreads over runs that produced a plan. */
  perPlan: {
    durationMs: Spread;
    toolCalls: Spread;
    searches: Spread;
    inputTokens: Spread;
    outputTokens: Spread;
    /** Null when no prices were given. */
    cost: Spread | null;
  };
  /** Sums over every run, declined and failed ones included. */
  totals: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cost: number | null };
  errors: { count: number; rate: number | null; byCode: Record<string, number>; expectedDeclines: number };
  verification: { checked: number; missing: number } | null;
}

const ratio = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);

/** Nearest-rank percentile: the smallest value with at least `fraction` of the values at or below it. */
export function percentile(values: readonly number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(fraction * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1];
}

function spread(values: readonly number[]): Spread {
  return { count: values.length, median: percentile(values, MEDIAN), p90: percentile(values, P90) };
}

/**
 * 95% Wilson score interval for `passes` out of `total`. Kept private to the
 * planner eval for now; the booking eval has its own in lib/evals/stats.ts and
 * the two can be merged later.
 */
export function wilsonInterval(passes: number, total: number): Interval | null {
  if (total <= 0) return null;
  const p = passes / total;
  const z2 = Z_95 ** 2;
  const centre = (p + z2 / (2 * total)) / (1 + z2 / total);
  const margin = (Z_95 * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total ** 2))) / (1 + z2 / total);
  return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

function tally(statuses: readonly CheckStatus[]): CheckTally {
  const count = (status: CheckStatus) => statuses.filter((s) => s === status).length;
  const pass = count("pass");
  const fail = count("fail");
  return { pass, fail, unknown: count("unknown"), notApplicable: count("not_applicable"), applicable: pass + fail, rate: ratio(pass, pass + fail), interval: wilsonInterval(pass, pass + fail) };
}

function caseReliability(caseId: string, trials: readonly ScoredRun[]): CaseReliability {
  const withStatus = (status: CheckStatus) => CHECK_NAMES.map((check) => ({ check, trials: trials.filter((t) => t.checks.some((c) => c.check === check && c.status === status)).length })).filter((c) => c.trials > 0);
  const failed = withStatus("fail");
  const cleanTrials = trials.filter((t) => t.checks.every((c) => c.status !== "fail")).length;
  return { caseId, trials: trials.length, cleanTrials, allPassed: failed.length === 0, failed, unknown: withStatus("unknown").map((c) => c.check) };
}

/** Groups the runs by case: did the case pass every check in every trial? */
export function reliabilityByCase(scored: readonly ScoredRun[]): CaseReliability[] {
  const ids = [...new Set(scored.map((s) => s.evalCase.id))];
  return ids.map((id) => caseReliability(id, scored.filter((s) => s.evalCase.id === id)));
}

/** Estimated cost of one run; cached input is priced as normal input, so this is an upper estimate. */
export function runCost(run: RunRecord, prices: TokenPrices | null): number | null {
  if (!prices) return null;
  return (run.inputTokens * prices.inputPerMillion + run.outputTokens * prices.outputPerMillion) / TOKENS_PER_MILLION;
}

function declineStats(scored: readonly ScoredRun[]): DeclineStats {
  const wasDeclined = (s: ScoredRun) => s.run.errorCode === DECLINE_CODE && s.run.plan === null;
  const hasErrored = (s: ScoredRun) => s.run.errorCode !== null && !wasDeclined(s);
  const expected = scored.filter((s) => s.evalCase.expect.mustDecline);
  const caught = expected.filter(wasDeclined);
  const missed = expected.filter((s) => !wasDeclined(s) && !hasErrored(s));
  const falseDeclines = scored.filter((s) => !s.evalCase.expect.mustDecline && wasDeclined(s));
  const errored = scored.filter(hasErrored).length;
  const correct = scored.length - errored - missed.length - falseDeclines.length;
  return {
    correct,
    total: scored.length,
    accuracy: ratio(correct, scored.length),
    errored,
    expectedDeclines: expected.length,
    caughtDeclines: caught.length,
    falseDeclines: falseDeclines.map((s) => s.evalCase.id),
    missedDeclines: missed.map((s) => s.evalCase.id),
  };
}

function errorStats(scored: readonly ScoredRun[]): Aggregate["errors"] {
  const isExpectedDecline = (s: ScoredRun) => Boolean(s.evalCase.expect.mustDecline) && s.run.errorCode === DECLINE_CODE;
  const failed = scored.filter((s) => s.run.errorCode !== null && !isExpectedDecline(s));
  const byCode = failed.reduce<Record<string, number>>((acc, s) => {
    const code = s.run.errorCode ?? "internal";
    return { ...acc, [code]: (acc[code] ?? 0) + 1 };
  }, {});
  return { count: failed.length, rate: ratio(failed.length, scored.length), byCode, expectedDeclines: scored.filter(isExpectedDecline).length };
}

function verificationStats(runs: readonly RunRecord[]): Aggregate["verification"] {
  const verified = runs.flatMap((r) => (r.verification ? [r.verification] : []));
  if (verified.length === 0) return null;
  return { checked: verified.reduce((sum, v) => sum + v.checked, 0), missing: verified.reduce((sum, v) => sum + v.missing.length, 0) };
}

function perPlanStats(plans: readonly RunRecord[], prices: TokenPrices | null): Aggregate["perPlan"] {
  return {
    durationMs: spread(plans.map((r) => r.durationMs)),
    toolCalls: spread(plans.map((r) => r.toolCalls)),
    searches: spread(plans.map((r) => r.searches)),
    inputTokens: spread(plans.map((r) => r.inputTokens)),
    outputTokens: spread(plans.map((r) => r.outputTokens)),
    cost: prices ? spread(plans.flatMap((r) => runCost(r, prices) ?? [])) : null,
  };
}

/** Rolls scored runs up into the numbers the report shows. Pure. */
export function aggregateRuns(scored: readonly ScoredRun[], prices: TokenPrices | null): Aggregate {
  const runs = scored.map((s) => s.run);
  const plans = runs.filter((r) => r.plan !== null);
  const statusesFor = (check: CheckName) => scored.flatMap((s) => s.checks.filter((c) => c.check === check).map((c) => c.status));
  const perCheck = Object.fromEntries(CHECK_NAMES.map((check) => [check, tally(statusesFor(check))])) as Record<CheckName, CheckTally>;
  const sum = (pick: (run: RunRecord) => number) => runs.reduce((total, run) => total + pick(run), 0);
  const proposed = sum((r) => r.proposedIds.length);
  const rejected = sum((r) => r.rejectedIds.length);

  return {
    runs: runs.length,
    plans: plans.length,
    cases: reliabilityByCase(scored),
    constraints: { overall: tally(scored.flatMap((s) => s.checks.map((c) => c.status))), perCheck },
    rejected: { proposed, rejected, rate: ratio(rejected, proposed) },
    inventedInPlans: sum((r) => inventedIds(r).length),
    decline: declineStats(scored),
    perPlan: perPlanStats(plans, prices),
    totals: {
      inputTokens: sum((r) => r.inputTokens),
      outputTokens: sum((r) => r.outputTokens),
      cacheReadTokens: sum((r) => r.cacheReadTokens),
      cost: prices ? sum((r) => runCost(r, prices) ?? 0) : null,
    },
    errors: errorStats(scored),
    verification: verificationStats(runs),
  };
}
