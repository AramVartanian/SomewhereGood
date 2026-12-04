import { z } from "zod";

/** A price range in CHF per person; either end may be unknown. */
export interface PriceRangeChf {
  minChf: number | null;
  maxChf: number | null;
}

const CHF = "CHF";
const NANOS_PER_UNIT = 1_000_000_000;

/** Google's Money type: units is an int64 sent as a string, nanos are 10^-9 units. */
const moneySchema = z.object({
  currencyCode: z.string(),
  units: z.union([z.string(), z.number()]).optional(),
  nanos: z.number().optional(),
});

/** Google's PriceRange: startPrice is inclusive, endPrice exclusive and may be unset (no upper bound). */
const priceRangeSchema = z.object({
  startPrice: moneySchema.optional(),
  endPrice: moneySchema.optional(),
});

type Money = z.infer<typeof moneySchema>;

function toAmount(money: Money): number | null {
  const units = Number(money.units ?? 0);
  if (!Number.isFinite(units)) return null;
  const amount = units + (money.nanos ?? 0) / NANOS_PER_UNIT;
  return amount >= 0 ? amount : null;
}

function isChf(money: Money | undefined): boolean {
  return !money || money.currencyCode.toUpperCase() === CHF;
}

/**
 * Reads Google's priceRange for a place. Kept only when every given end is in
 * CHF; anything absent, malformed, in another currency, or without a usable
 * figure parses to null, so stored searches without the field keep working.
 */
export function parsePriceRange(raw: unknown): PriceRangeChf | null {
  const parsed = priceRangeSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { startPrice, endPrice } = parsed.data;
  if (!startPrice && !endPrice) return null;
  if (!isChf(startPrice) || !isChf(endPrice)) return null;

  const minChf = startPrice ? toAmount(startPrice) : null;
  const maxChf = endPrice ? toAmount(endPrice) : null;
  if (!maxChf && !minChf) return null;
  if (minChf !== null && maxChf !== null && maxChf < minChf) return null;
  return { minChf, maxChf };
}
