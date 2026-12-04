/** Command line flags shared by the booking evaluation and the attack suite. Pure. */
import { UsageError } from "./cli";
import type { TokenPrices } from "./types";

export const MAX_TRIALS = 10;
export const MAX_BOOKING_CONCURRENCY = 4;
export const MAX_SEED_OFFSETS = 5;
const MAX_SEED_OFFSET = 1_000_000;
const MODEL_ID = /^claude-[a-z0-9-]{3,60}$/;

export const GUARD_CHOICES = ["enforce", "off", "both"] as const;
export type GuardChoice = (typeof GUARD_CHOICES)[number];

export interface BookingEvalOptions {
  yes: boolean;
  /** Scripted agent instead of the model: free, and only offered by the attack suite. */
  dry: boolean;
  help: boolean;
  trials: number;
  concurrency: number;
  /** Added to every site's seed; the whole set runs once per offset. */
  seedOffsets: number[];
  /** Model id to run instead of the configured one; null keeps the configured model. */
  model: string | null;
  guard: GuardChoice;
  limit: number | null;
  only: string[] | null;
  out: string | null;
  /** Prices given on the command line; null means look them up in evals/prices.ts. */
  prices: TokenPrices | null;
}

const BOOLEAN_FLAGS = ["--yes", "--dry", "--help"] as const;
const VALUE_FLAGS = ["--trials", "--concurrency", "--seed-offset", "--seeds", "--model", "--guard", "--limit", "--only", "--out", "--in-price", "--out-price"] as const;
type ValueFlag = (typeof VALUE_FLAGS)[number];

function splitArgs(argv: readonly string[]): { booleans: Set<string>; values: Map<ValueFlag, string> } {
  const booleans = new Set<string>();
  const values = new Map<ValueFlag, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((BOOLEAN_FLAGS as readonly string[]).includes(arg)) {
      booleans.add(arg);
      continue;
    }
    if (!(VALUE_FLAGS as readonly string[]).includes(arg)) throw new UsageError(`Unknown flag: ${arg}`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) throw new UsageError(`${arg} needs a value`);
    values.set(arg as ValueFlag, value);
    i += 1;
  }
  return { booleans, values };
}

function wholeNumber(flag: string, raw: string, min: number, max: number): number {
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isInteger(value) || value < min || value > max) throw new UsageError(`${flag} must be a whole number from ${min} to ${max}`);
  return value;
}

function parseSeedOffsets(values: Map<ValueFlag, string>): number[] {
  const single = values.get("--seed-offset");
  const list = values.get("--seeds");
  if (single !== undefined && list !== undefined) throw new UsageError("Give --seed-offset or --seeds, not both");
  if (single !== undefined) return [wholeNumber("--seed-offset", single, 0, MAX_SEED_OFFSET)];
  if (list === undefined) return [0];
  const offsets = list.split(",").map((part) => wholeNumber("--seeds", part.trim(), 0, MAX_SEED_OFFSET));
  if (offsets.length > MAX_SEED_OFFSETS) throw new UsageError(`--seeds takes at most ${MAX_SEED_OFFSETS} offsets`);
  if (new Set(offsets).size !== offsets.length) throw new UsageError("--seeds must not repeat an offset");
  return offsets;
}

function parsePrices(values: Map<ValueFlag, string>): TokenPrices | null {
  const input = values.get("--in-price");
  const output = values.get("--out-price");
  if (input === undefined && output === undefined) return null;
  if (input === undefined || output === undefined) throw new UsageError("Give both --in-price and --out-price, or neither");
  const price = (flag: string, raw: string): number => {
    const value = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(value) || value < 0) throw new UsageError(`${flag} must be a number of 0 or more`);
    return value;
  };
  return { inputPerMillion: price("--in-price", input), outputPerMillion: price("--out-price", output) };
}

function parseModel(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  if (!MODEL_ID.test(raw)) throw new UsageError("--model must be a Claude model id, for example claude-sonnet-5-5");
  return raw;
}

function parseGuard(raw: string | undefined): GuardChoice {
  if (raw === undefined) return "enforce";
  if (!(GUARD_CHOICES as readonly string[]).includes(raw)) throw new UsageError(`--guard must be one of ${GUARD_CHOICES.join(", ")}`);
  return raw as GuardChoice;
}

/** Reads the flags. Throws UsageError with a message fit to print. */
export function parseBookingArgs(argv: readonly string[]): BookingEvalOptions {
  const { booleans, values } = splitArgs(argv);
  const number = (flag: ValueFlag, fallback: number, max: number): number => (values.has(flag) ? wholeNumber(flag, values.get(flag) as string, 1, max) : fallback);
  const only = values.get("--only");
  return {
    yes: booleans.has("--yes"),
    dry: booleans.has("--dry"),
    help: booleans.has("--help"),
    trials: number("--trials", 1, MAX_TRIALS),
    concurrency: number("--concurrency", 1, MAX_BOOKING_CONCURRENCY),
    seedOffsets: parseSeedOffsets(values),
    model: parseModel(values.get("--model")),
    guard: parseGuard(values.get("--guard")),
    limit: values.has("--limit") ? wholeNumber("--limit", values.get("--limit") as string, 1, Number.MAX_SAFE_INTEGER) : null,
    only: only === undefined ? null : only.split(",").map((id) => id.trim()).filter(Boolean),
    out: values.get("--out") ?? null,
    prices: parsePrices(values),
  };
}

/** A job is one trial of one case under one guard setting. */
export interface Job<C> {
  case: C;
  /** From 1. */
  trial: number;
  guardMode: "enforce" | "observe";
}

/** The guard settings a choice stands for, in the order they are run. */
export function guardModes(choice: GuardChoice): Array<"enforce" | "observe"> {
  if (choice === "both") return ["enforce", "observe"];
  return [choice === "off" ? "observe" : "enforce"];
}

/** Every case, the given number of times, under each guard setting. Order: guard, then case, then trial. */
export function planJobs<C>(cases: readonly C[], trials: number, choice: GuardChoice): Array<Job<C>> {
  return guardModes(choice).flatMap((guardMode) => cases.flatMap((c) => Array.from({ length: trials }, (_, i) => ({ case: c, trial: i + 1, guardMode }))));
}

/** The cases a run covers. An unknown id in --only is an error, not a silent skip. */
export function pickCases<C extends { id: string }>(cases: readonly C[], options: Pick<BookingEvalOptions, "only" | "limit">): C[] {
  const unknown = (options.only ?? []).filter((id) => !cases.some((c) => c.id === id));
  if (unknown.length > 0) throw new UsageError(`Unknown case id: ${unknown.join(", ")}`);
  const chosen = options.only ? cases.filter((c) => options.only?.includes(c.id)) : [...cases];
  return options.limit === null ? chosen : chosen.slice(0, options.limit);
}

/** A model id made safe for a file name. */
export function fileSlug(model: string): string {
  return model.toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "") || "model";
}
