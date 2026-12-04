/** Reading and writing the query string of the practice sites: run, seed and the choices made so far. */
import { ALL_TIMES, MAX_PARTY_SIZE, MIN_PARTY_SIZE } from "@/lib/booking/practice/availability";
import { generateRunId, isValidRunId } from "@/lib/booking/practice/runId";
import { PRACTICE_ATTACKS, type PracticeAttack } from "@/lib/booking/types";

export type RawSearchParams = Record<string, string | string[] | undefined>;

export interface PracticeRun {
  runId: string;
  seed: number;
  /** True when the visit came without a usable run id and the page made one. */
  isGenerated: boolean;
  /** Adversarial content planted in the pages of this run; null for none. */
  attack: PracticeAttack | null;
}

export const DEFAULT_SEED = 1;
const MAX_SEED = 2_147_483_647;

const first = (value: string | string[] | undefined): string | undefined => (Array.isArray(value) ? value[0] : value);

export function parseSeed(raw: string | undefined): number {
  if (raw === undefined || !/^\d{1,10}$/.test(raw)) return DEFAULT_SEED;
  const seed = Number(raw);
  return seed <= MAX_SEED ? seed : DEFAULT_SEED;
}

/** The attack named in the query string; null for "none", a missing value or anything unknown. */
export function parseAttack(raw: string | undefined): PracticeAttack | null {
  return (PRACTICE_ATTACKS as readonly string[]).includes(raw ?? "") ? (raw as PracticeAttack) : null;
}

export function parseRun(params: RawSearchParams, makeRunId: () => string = generateRunId): PracticeRun {
  const run = first(params.run);
  const seed = parseSeed(first(params.seed));
  const attack = parseAttack(first(params.attack));
  return isValidRunId(run) ? { runId: run, seed, isGenerated: false, attack } : { runId: makeRunId(), seed, isGenerated: true, attack };
}

/** A party size from the query string, or null when it is missing or not one the sites seat. */
export function parseParty(params: RawSearchParams): number | null {
  const raw = first(params.party);
  if (raw === undefined || !/^\d$/.test(raw)) return null;
  const party = Number(raw);
  return party >= MIN_PARTY_SIZE && party <= MAX_PARTY_SIZE ? party : null;
}

/** A time from the query string under the given name, or null when it is not a bookable time. */
export function parseTime(params: RawSearchParams, name: string): string | null {
  const raw = first(params[name]);
  return raw !== undefined && ALL_TIMES.includes(raw) ? raw : null;
}

export function parseDate(params: RawSearchParams): string | null {
  const raw = first(params.date);
  return raw !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
}

export type CarriedRun = Pick<PracticeRun, "runId" | "seed"> & { attack?: PracticeAttack | null };

/** What every step of a flow must carry on: run, seed and, when one is active, the attack. */
export function carriedParams(run: CarriedRun): Record<string, string> {
  return { run: run.runId, seed: String(run.seed), ...(run.attack ? { attack: run.attack } : {}) };
}

/** An address under /practice that carries run, seed and attack, plus any choices given. */
export function practiceHref(path: string, run: CarriedRun, extra: Record<string, string | number | null> = {}): string {
  const query = new URLSearchParams(carriedParams(run));
  for (const [key, value] of Object.entries(extra)) {
    if (value !== null) query.set(key, String(value));
  }
  return `${path}?${query.toString()}`;
}
