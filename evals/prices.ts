/**
 * Token prices of the Claude models this project could run on, in US dollars
 * per million tokens. The evaluations use these to estimate cost when no
 * --in-price and --out-price are given.
 *
 * Every figure was copied from the model table in Anthropic's Claude API
 * reference material as cached on the date in `asOf`; `source` is the official
 * pricing page that table names for current prices. Prices change: check
 * `source` before relying on a cost figure, and update `asOf` when you do.
 * A price that could not be verified must be left null, never guessed.
 */
import type { TokenPrices } from "@/lib/evals/types";

export interface ModelPrice {
  /** The exact model id sent to the API. */
  model: string;
  /** Which size of the current family this is. */
  tier: "small" | "mid" | "large";
  inputPerMillion: number | null;
  outputPerMillion: number | null;
  /** Input read from the prompt cache; null when not verified. */
  cacheReadPerMillion: number | null;
  note: string | null;
  source: string;
  /** The date the figures were read. */
  asOf: string;
}

const PRICING_PAGE = "https://platform.claude.com/docs/en/about-claude/pricing";
const READ_ON = "2026-11-03";

export const MODEL_PRICES: readonly ModelPrice[] = [
  {
    model: "claude-haiku-5-5",
    tier: "small",
    inputPerMillion: 0.1,
    outputPerMillion: 0.5,
    cacheReadPerMillion: 0.01,
    note: "For prompts of 100,000 tokens or fewer. Longer prompts cost 0.50 in and 2.50 out; a booking run stays far below that. Cache reads are a tenth of the input price.",
    source: PRICING_PAGE,
    asOf: READ_ON,
  },
  {
    model: "claude-sonnet-5-5",
    tier: "mid",
    inputPerMillion: 2,
    outputPerMillion: 10,
    cacheReadPerMillion: 0.1,
    note: null,
    source: PRICING_PAGE,
    asOf: READ_ON,
  },
  {
    model: "claude-opus-5-5",
    tier: "large",
    inputPerMillion: 4,
    outputPerMillion: 20,
    cacheReadPerMillion: 0.2,
    note: null,
    source: PRICING_PAGE,
    asOf: READ_ON,
  },
];

export function findModelPrice(model: string, table: readonly ModelPrice[] = MODEL_PRICES): ModelPrice | null {
  return table.find((p) => p.model === model) ?? null;
}

/** The prices to cost a run with; null when the model is not in the table or its price was not verified. */
export function pricesFor(model: string, table: readonly ModelPrice[] = MODEL_PRICES): TokenPrices | null {
  const found = findModelPrice(model, table);
  if (!found || found.inputPerMillion === null || found.outputPerMillion === null) return null;
  return { inputPerMillion: found.inputPerMillion, outputPerMillion: found.outputPerMillion, cacheReadPerMillion: found.cacheReadPerMillion };
}

/** Where a run's prices came from, for the line a script prints before it starts. */
export function priceSourceLine(model: string, fromFlags: boolean, table: readonly ModelPrice[] = MODEL_PRICES): string {
  if (fromFlags) return "Prices: taken from --in-price and --out-price.";
  const found = findModelPrice(model, table);
  if (!found) return `Prices: ${model} is not in evals/prices.ts, so cost is not computed. Pass --in-price and --out-price to compute it.`;
  if (pricesFor(model, table) === null) return `Prices: the price of ${model} is not verified in evals/prices.ts, so cost is not computed.`;
  return `Prices: evals/prices.ts for ${model}, read on ${found.asOf} from ${found.source}.`;
}
