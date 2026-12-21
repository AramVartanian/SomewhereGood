import type { Plan, PlanContext, PlanPlace } from "./types";

/** What one place costs per person in CHF; maxChf null means no upper bound. */
export interface PlaceCost {
  minChf: number;
  maxChf: number | null;
  source: "google" | "estimate";
}

export interface CostEstimate {
  minChf: number;
  maxChf: number | null;
  /** Stops with a price that went into the range. */
  counted: number;
  /** Stops with no price information; never given an invented price. */
  unknown: { id: string; name: string }[];
  /** True when any counted stop used the price level rather than Google's range. */
  anyEstimate: boolean;
  /** One section per day ("Day 1: ...") with no timeline: the range covers all days. */
  multiDay: boolean;
  /** Every counted stop is Free or $: what the planner allows for the "free or almost free" setting. */
  onlyFreeOrCheap: boolean;
  /** True where prices are in another currency, so nothing here can be added up in CHF. */
  localCurrency?: boolean;
}

/** Plain Zurich ranges for the price label the card shows; "$$$$" has no upper bound. */
const LABEL_RANGES: Readonly<Record<string, { minChf: number; maxChf: number | null }>> = {
  Free: { minChf: 0, maxChf: 0 },
  $: { minChf: 10, maxChf: 25 },
  $$: { minChf: 25, maxChf: 50 },
  $$$: { minChf: 50, maxChf: 90 },
  $$$$: { minChf: 90, maxChf: null },
};

const ROUND_TO = 5;
const DAY_HEADING = /^\s*day\s*\d+/i;
const CHEAP_LABELS = new Set(["Free", "$"]);
/** Top of the $ range; a Google range up to this counts as cheap. */
const CHEAP_MAX_CHF = 25;
const BUDGET_BUCKETS: Readonly<Record<string, number | null>> = { "0": 0, "30": 30, "80": 80, "999": null };

/** Google's range when present, otherwise the price label as a Zurich estimate, otherwise null. Always null where prices are not in CHF. */
export function placeCost(place: PlanPlace): PlaceCost | null {
  if (place.inChf === false) return null;
  const range = place.priceRange;
  if (range && (range.minChf !== null || range.maxChf !== null)) {
    return { minChf: range.minChf ?? 0, maxChf: range.maxChf, source: "google" };
  }
  const fromLabel = place.price ? LABEL_RANGES[place.price] : undefined;
  return fromLabel ? { ...fromLabel, source: "estimate" } : null;
}

function isFreeOrCheap(place: PlanPlace, cost: PlaceCost): boolean {
  if (place.price) return CHEAP_LABELS.has(place.price);
  return cost.maxChf !== null && cost.maxChf <= CHEAP_MAX_CHF;
}

function isMultiDay(plan: Plan): boolean {
  return plan.timeline.length === 0 && plan.sections.some((s) => DAY_HEADING.test(s.heading));
}

/** Adds up the first place of each section (the stops) into a per-person range. */
export function estimateCost(plan: Plan): CostEstimate {
  const stops = plan.sections.flatMap((s) => s.places.slice(0, 1));
  const priced = stops.map((place) => ({ place, cost: placeCost(place) }));
  const known = priced.flatMap(({ cost }) => (cost ? [cost] : []));
  return {
    ...(stops.some((place) => place.inChf === false) ? { localCurrency: true } : {}),
    minChf: known.reduce((sum, c) => sum + c.minChf, 0),
    maxChf: known.some((c) => c.maxChf === null) ? null : known.reduce((sum, c) => sum + (c.maxChf ?? 0), 0),
    counted: known.length,
    unknown: priced.filter(({ cost }) => !cost).map(({ place }) => ({ id: place.id, name: place.name })),
    anyEstimate: known.some((c) => c.source === "estimate"),
    multiDay: isMultiDay(plan),
    onlyFreeOrCheap: known.length > 0 && priced.every(({ place, cost }) => !cost || isFreeOrCheap(place, cost)),
  };
}

function roundChf(amount: number): number {
  return Math.round(amount / ROUND_TO) * ROUND_TO;
}

/** The budget to judge against in CHF: the typed amount, else the bucket; null means no verdict. */
export function budgetLimit(context: PlanContext | null | undefined): number | null {
  if (!context) return null;
  if (typeof context.budgetChf === "number" && context.budgetChf > 0) return context.budgetChf;
  return context.budget ? (BUDGET_BUCKETS[context.budget] ?? null) : null;
}

type Verdict = "inside" | "maybe" | "over";

function verdictFor(cost: CostEstimate, limit: number): Verdict {
  if (cost.minChf > limit) return "over";
  if (cost.maxChf !== null && cost.maxChf <= limit) return "inside";
  return "maybe";
}

function verdictText(verdict: Verdict, limit: number, hasUnknown: boolean): string {
  if (limit === 0) {
    return { inside: "as you asked", maybe: "may not be free", over: "not free" }[verdict];
  }
  const budget = `your CHF ${limit} budget`;
  if (verdict === "inside") return hasUnknown ? `inside ${budget} for the stops with a price` : `inside ${budget}`;
  return verdict === "maybe" ? `may go over ${budget}` : `over ${budget}`;
}

function rangeText(cost: CostEstimate): string {
  const per = cost.multiDay ? "per person for all days" : "per person";
  const min = roundChf(cost.minChf);
  if (cost.maxChf === null) return `From about CHF ${min} ${per}`;
  const max = roundChf(cost.maxChf);
  if (max === 0) return "Nothing to pay at the stops";
  return min === max ? `About CHF ${min} ${per}` : `About CHF ${min} to ${max} ${per}`;
}

function unknownText(count: number): string | null {
  if (count === 0) return null;
  return count === 1 ? "1 stop has no listed price." : `${count} stops have no listed price.`;
}

/**
 * The budget to give a verdict on, or null for none: no verdict for a plan over
 * several days (the range covers all of them, the budget one), and none for the
 * free or almost free setting when every counted stop is Free or $, which that setting allows.
 */
function verdictLimit(cost: CostEstimate, context: PlanContext | null | undefined): number | null {
  if (cost.multiDay) return null;
  const limit = budgetLimit(context);
  if (limit === 0 && cost.onlyFreeOrCheap && cost.maxChf !== 0) return null;
  return limit;
}

/** Outside Switzerland a CHF budget cannot be judged, and the visitor who set one should know. */
function localCurrencyLine(context: PlanContext | null | undefined): string | null {
  const limit = budgetLimit(context);
  return limit ? `We cannot check your CHF ${limit} budget here: prices are in the local currency. The cards show Google's price level.` : null;
}

/** The sentence shown under the settings row; null when no stop has a price. */
export function costLine(cost: CostEstimate, context: PlanContext | null | undefined): string | null {
  if (cost.localCurrency) return localCurrencyLine(context);
  if (cost.counted === 0) return null;
  const limit = verdictLimit(cost, context);
  const hasUnknown = cost.unknown.length > 0;
  const verdict = limit === null ? null : verdictText(verdictFor(cost, limit), limit, hasUnknown);
  const first = `${rangeText(cost)}${verdict ? `, ${verdict}` : ""}.`;
  return [first, unknownText(cost.unknown.length)].filter(Boolean).join(" ");
}

function chf(amount: number): number {
  return Math.round(amount);
}

/** What a card shows in place of "$$"; null when the place has no price information. Outside Switzerland it stays "$$". */
export function priceText(place: PlanPlace): string | null {
  if (place.inChf === false) return place.price;
  const cost = placeCost(place);
  if (!cost) return null;
  if (cost.maxChf === 0) return "Free";
  const prefix = cost.source === "estimate" ? "about " : "";
  if (cost.maxChf === null) return `from ${prefix}CHF ${chf(cost.minChf)}`;
  if (cost.minChf === 0) return `up to ${prefix}CHF ${chf(cost.maxChf)}`;
  if (chf(cost.minChf) === chf(cost.maxChf)) return `${prefix}CHF ${chf(cost.minChf)}`;
  return `${prefix}CHF ${chf(cost.minChf)} to ${chf(cost.maxChf)}`;
}
