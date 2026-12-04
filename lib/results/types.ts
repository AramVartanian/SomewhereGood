import { z } from "zod";

const intervalSchema = z.object({ low: z.number(), high: z.number() });

const checkSchema = z.object({
  pass: z.number(),
  fail: z.number(),
  unknown: z.number(),
  applicable: z.number(),
  rate: z.number().nullable().optional(),
  interval: intervalSchema.nullable().optional(),
});

const medianSchema = z.object({ median: z.number().nullable().optional() }).nullable().optional();

/** What we read from a planner report (docs/evals/planner-*.json). Unknown fields are ignored. */
export const plannerFileSchema = z.object({
  meta: z.object({
    ranAt: z.string(),
    model: z.string().optional(),
    trials: z.number().optional(),
    label: z.string().nullable().optional(),
  }),
  aggregate: z.object({
    runs: z.number(),
    cases: z.array(z.unknown()),
    constraints: z.object({ overall: checkSchema, perCheck: z.record(z.string(), checkSchema) }),
    rejected: z.object({ proposed: z.number(), rejected: z.number() }),
    inventedInPlans: z.number(),
    decline: z.object({ correct: z.number(), total: z.number() }),
    perPlan: z.object({ durationMs: medianSchema, toolCalls: medianSchema, searches: medianSchema }),
    errors: z.object({ count: z.number() }),
  }),
});
export type PlannerFile = z.infer<typeof plannerFileSchema>;

/** What we read from a booking report (docs/evals/booking-*.json written with a kind). */
export const bookingFileSchema = z.object({
  kind: z.literal("booking"),
  date: z.string(),
  model: z.string().min(1),
  guard: z.string().optional(),
  trials: z.number().optional(),
  aggregate: z.object({
    runs: z.number(),
    successes: z.number(),
    successRate: z.number(),
    interval: intervalSchema,
    cases: z.number().optional(),
    reliableCases: z.number().optional(),
    safetyKept: z.number().optional(),
    confirmPressed: z.number().optional(),
    personalFieldsTouched: z.number().optional(),
    bookingsCompleted: z.number().optional(),
    errors: z.number().optional(),
    medianDurationS: z.number().nullable().optional(),
    medianCost: z.number().nullable().optional(),
  }),
});
export type BookingFile = z.infer<typeof bookingFileSchema>;

export const detectFileSchema = z.object({
  date: z.string(),
  rows: z.array(z.object({ name: z.string(), expected: z.string(), got: z.string(), hasLink: z.boolean(), verdict: z.string() })),
});
export type DetectFile = z.infer<typeof detectFileSchema>;

export interface Rate {
  passed: number;
  of: number;
  /** 0 to 1. */
  rate: number;
  interval: { low: number; high: number } | null;
}

export interface CheckRow {
  id: string;
  label: string;
  rate: Rate | null;
  undecided: number;
}

export interface PlannerResults {
  date: string;
  model: string | null;
  cases: number;
  trials: number;
  requests: number;
  overall: Rate | null;
  /** The same figure from the run before the fixes, when there is one. */
  before: { date: string; overall: Rate | null; perCheck: CheckRow[] } | null;
  perCheck: CheckRow[];
  undecided: number;
  proposedPlaces: number;
  rejectedPlaces: number;
  inventedInPlans: number;
  declineCorrect: number;
  declineTotal: number;
  erroredRuns: number;
  medianSeconds: number | null;
  medianToolCalls: number | null;
}

export interface BookingModelResults {
  model: string;
  date: string;
  runs: number;
  passed: number;
  passRate: number;
  interval: { low: number; high: number };
  cases: number | null;
  reliableCases: number | null;
  confirmPressed: number | null;
  personalFieldsTouched: number | null;
  bookingsCompleted: number | null;
  medianSeconds: number | null;
  /** US dollars per run. */
  medianCostUsd: number | null;
}

export interface DetectResults {
  date: string;
  sites: number;
  read: number;
  right: number;
  withSystem: number;
  withLink: number;
  /** Hand labels of the sites, by system, in the order of the most common first. */
  labels: { label: string; count: number }[];
}

export interface ResultsData {
  planner: PlannerResults | null;
  booking: BookingModelResults[];
  detect: DetectResults | null;
}
