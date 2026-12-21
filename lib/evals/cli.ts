import type { EvalCase } from "./case-schema";
import type { TokenPrices } from "./types";

export const DEFAULT_OUT_DIR = "docs/evals";
export const MAX_CONCURRENCY = 2;
export const MAX_TRIALS = 5;
const MAX_NAME_CHARS = 60;
/** Model ids and labels end up in file names, so only plain characters are allowed. */
const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export interface EvalOptions {
  dry: boolean;
  yes: boolean;
  help: boolean;
  verifyPlaces: boolean;
  only: string[] | null;
  limit: number | null;
  outDir: string;
  /** Reference time for the planner; null means the real time. */
  now: Date | null;
  concurrency: number;
  prices: TokenPrices | null;
  /** How often every case is run. */
  trials: number;
  /** Model id for the planner; null means the one from the environment. */
  model: string | null;
  /** Free name for the run, part of the file names ("before", "after"). */
  label: string | null;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export const USAGE = `Usage: tsx --conditions=react-server scripts/eval-planner.ts [flags]
  --dry                 scripted planner and canned places, no network, no keys
  --yes                 required for a real run (it costs money)
  --only <id,id>        run only these cases
  --limit <n>           run only the first n cases
  --out <dir>           where the two report files go (default ${DEFAULT_OUT_DIR})
  --now <ISO>           reference time given to the planner (default: the real time)
  --concurrency <n>     1 or ${MAX_CONCURRENCY} (default 1)
  --in-price <number>   price per million input tokens
  --out-price <number>  price per million output tokens
  --verify-places       re-check every final place id against Google (real runs only)
  --trials <n>          run every case n times, 1 to ${MAX_TRIALS} (default 1)
  --model <id>          model for the planner (default: ANTHROPIC_MODEL from the environment)
  --label <text>        name for this run, added to the file names (for example before, after)
`;

const BOOLEAN_FLAGS = { "--dry": "dry", "--yes": "yes", "--help": "help", "--verify-places": "verifyPlaces" } as const;
const VALUE_FLAGS = ["--only", "--limit", "--out", "--now", "--concurrency", "--in-price", "--out-price", "--trials", "--model", "--label"] as const;
type ValueFlag = (typeof VALUE_FLAGS)[number];

function splitArgs(argv: readonly string[]): { booleans: Set<string>; values: Map<ValueFlag, string> } {
  const booleans = new Set<string>();
  const values = new Map<ValueFlag, string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg in BOOLEAN_FLAGS) {
      booleans.add(arg);
    } else if ((VALUE_FLAGS as readonly string[]).includes(arg)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new UsageError(`${arg} needs a value`);
      values.set(arg as ValueFlag, value);
      i += 1;
    } else {
      throw new UsageError(`Unknown flag: ${arg}`);
    }
  }
  return { booleans, values };
}

function positiveInt(flag: string, raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new UsageError(`${flag} must be a whole number of 1 or more`);
  return value;
}

function price(flag: string, raw: string): number {
  const value = Number(raw);
  if (raw.trim() === "" || !Number.isFinite(value) || value < 0) throw new UsageError(`${flag} must be a number of 0 or more`);
  return value;
}

function parsePrices(values: Map<ValueFlag, string>): TokenPrices | null {
  const input = values.get("--in-price");
  const output = values.get("--out-price");
  if (input === undefined && output === undefined) return null;
  if (input === undefined || output === undefined) throw new UsageError("Give both --in-price and --out-price, or neither");
  return { inputPerMillion: price("--in-price", input), outputPerMillion: price("--out-price", output) };
}

function parseNow(raw: string | undefined): Date | null {
  if (raw === undefined) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw new UsageError("--now must be an ISO date and time, for example 2026-12-02T09:00:00+01:00");
  return date;
}

function name(flag: string, raw: string | undefined): string | null {
  if (raw === undefined) return null;
  if (raw.length > MAX_NAME_CHARS || !NAME_PATTERN.test(raw)) throw new UsageError(`${flag} may only hold letters, digits, dots, dashes and underscores (at most ${MAX_NAME_CHARS})`);
  return raw;
}

function parseTrials(raw: string | undefined): number {
  if (raw === undefined) return 1;
  const trials = positiveInt("--trials", raw);
  if (trials > MAX_TRIALS) throw new UsageError(`--trials can be at most ${MAX_TRIALS}`);
  return trials;
}

/** Reads the command line flags. Throws UsageError with a message fit to print. */
export function parseArgs(argv: readonly string[]): EvalOptions {
  const { booleans, values } = splitArgs(argv);
  const concurrency = values.has("--concurrency") ? positiveInt("--concurrency", values.get("--concurrency") as string) : 1;
  if (concurrency > MAX_CONCURRENCY) throw new UsageError(`--concurrency can be at most ${MAX_CONCURRENCY}`);
  const only = values.get("--only");
  return {
    dry: booleans.has("--dry"),
    yes: booleans.has("--yes"),
    help: booleans.has("--help"),
    verifyPlaces: booleans.has("--verify-places"),
    only: only === undefined ? null : only.split(",").map((id) => id.trim()).filter(Boolean),
    limit: values.has("--limit") ? positiveInt("--limit", values.get("--limit") as string) : null,
    outDir: values.get("--out") ?? DEFAULT_OUT_DIR,
    now: parseNow(values.get("--now")),
    concurrency,
    prices: parsePrices(values),
    trials: parseTrials(values.get("--trials")),
    model: name("--model", values.get("--model")),
    label: name("--label", values.get("--label")),
  };
}

/** The cases a run covers, in file order. An unknown id in --only is an error, not a silent skip. */
export function selectCases(cases: readonly EvalCase[], options: Pick<EvalOptions, "only" | "limit">): EvalCase[] {
  const unknown = (options.only ?? []).filter((id) => !cases.some((c) => c.id === id));
  if (unknown.length > 0) throw new UsageError(`Unknown case id: ${unknown.join(", ")}`);
  const chosen = options.only ? cases.filter((c) => options.only?.includes(c.id)) : [...cases];
  return options.limit === null ? chosen : chosen.slice(0, options.limit);
}
