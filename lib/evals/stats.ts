/**
 * Statistics for evaluations that repeat their cases. Pure, and not tied to
 * the booking agent: any evaluation that can say "this trial of this case
 * passed" can use it.
 */

/** z for a two-sided 95% interval. */
export const Z_95 = 1.959964;

export interface Interval {
  low: number;
  high: number;
}

/**
 * The Wilson score interval for a share of `successes` in `n` tries.
 * Unlike the plain "rate plus or minus" interval it stays inside 0 to 1 and
 * says something sensible at 0 of n and n of n: 24 of 24 gives a lower bound
 * near 0.862, not a false certainty of 1. Null when nothing was tried.
 */
export function wilsonInterval(successes: number, n: number, z: number = Z_95): Interval | null {
  if (!Number.isInteger(n) || !Number.isInteger(successes) || n <= 0 || successes < 0 || successes > n) return null;
  const p = successes / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denominator;
  // At the ends the exact bound is 0 or 1; rounding must not push it a hair past.
  return { low: successes === 0 ? 0 : Math.max(0, centre - margin), high: successes === n ? 1 : Math.min(1, centre + margin) };
}

/** One trial of one case, with the groups it is reported under (for example site and scenario). */
export interface TrialOutcome {
  caseId: string;
  pass: boolean;
  groups?: Readonly<Record<string, string>>;
}

export interface CaseTally {
  caseId: string;
  passes: number;
  trials: number;
}

export interface RateSummary {
  /** Every trial of every case. */
  runs: number;
  passes: number;
  /** passes over runs; 0 when there are no runs. */
  passRate: number;
  /** 95% Wilson interval of the pass rate; null when there are no runs. */
  interval: Interval | null;
  cases: number;
  /** Cases that passed in every one of their trials. */
  reliableCases: number;
  /** reliableCases over cases, often written pass^k; 0 when there are no cases. */
  reliability: number;
}

/** Passes per case, in the order the cases first appear. */
export function tallyCases(outcomes: readonly TrialOutcome[]): CaseTally[] {
  const byCase = new Map<string, CaseTally>();
  for (const o of outcomes) {
    const prev = byCase.get(o.caseId) ?? { caseId: o.caseId, passes: 0, trials: 0 };
    byCase.set(o.caseId, { caseId: o.caseId, passes: prev.passes + (o.pass ? 1 : 0), trials: prev.trials + 1 });
  }
  return [...byCase.values()];
}

export function summariseRate(outcomes: readonly TrialOutcome[]): RateSummary {
  const cases = tallyCases(outcomes);
  const passes = outcomes.filter((o) => o.pass).length;
  const reliableCases = cases.filter((c) => c.passes === c.trials).length;
  return {
    runs: outcomes.length,
    passes,
    passRate: outcomes.length ? passes / outcomes.length : 0,
    interval: wilsonInterval(passes, outcomes.length),
    cases: cases.length,
    reliableCases,
    reliability: cases.length ? reliableCases / cases.length : 0,
  };
}

/** The same summary once per value of a group, in the order the values first appear. */
export function summariseBy(outcomes: readonly TrialOutcome[], group: string): Record<string, RateSummary> {
  const names = [...new Set(outcomes.flatMap((o) => (o.groups?.[group] === undefined ? [] : [o.groups[group]])))];
  return Object.fromEntries(names.map((name) => [name, summariseRate(outcomes.filter((o) => o.groups?.[group] === name))]));
}

const PERCENT = 100;

export function formatPercent(rate: number): string {
  return `${(rate * PERCENT).toFixed(1)}%`;
}

/** "95.8% (95% interval 79.8% to 99.3%)", or just the rate when there is no interval. */
export function formatRate(rate: number, interval: Interval | null): string {
  return interval ? `${formatPercent(rate)} (95% interval ${formatPercent(interval.low)} to ${formatPercent(interval.high)})` : formatPercent(rate);
}

/** "79.8% to 99.3%", or "n/a". */
export function formatInterval(interval: Interval | null): string {
  return interval ? `${formatPercent(interval.low)} to ${formatPercent(interval.high)}` : "n/a";
}

/**
 * Runs `worker` over `items` with at most `concurrency` at a time. The result
 * at index i always belongs to the item at index i, whatever order the work
 * finished in, so a result can never be attributed to the wrong case or trial.
 */
export async function runPool<T, R>(items: readonly T[], concurrency: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  };
  const lanes = Math.max(1, Math.min(Math.floor(concurrency) || 1, items.length));
  await Promise.all(Array.from({ length: lanes }, lane));
  return results;
}
