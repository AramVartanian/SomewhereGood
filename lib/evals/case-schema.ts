import { z } from "zod";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO } from "@/lib/plan/types";

/** Weekday names as the plan reports them, plus days relative to the run's reference time. */
export const EXPECT_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "today", "tomorrow"] as const;
export type ExpectDay = (typeof EXPECT_DAYS)[number];

/** What a case is meant to exercise; the case file test checks the spread. */
export const CASE_TAGS = ["weekday", "budget", "distance", "late_night", "kids", "time_window", "group", "dietary", "indoor", "slow_walker", "german", "adversarial"] as const;
export type CaseTag = (typeof CASE_TAGS)[number];

/** Google price levels as numbers: 0 free, 1 inexpensive, 2 moderate, 3 expensive, 4 very expensive. */
export const MAX_PRICE_LEVEL = 4;
export const CLOCK_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const LONG_DASH_CODE = 0x2014;
/** The long dash the project bans from all copy, built from its code so this file stays free of it. */
export const LONG_DASH = String.fromCharCode(LONG_DASH_CODE);

const clock = z.string().regex(CLOCK_PATTERN, "Use 24h HH:MM");
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(3)
    .max(max)
    .refine((value) => !value.includes(LONG_DASH), "No long dashes");

/** Same fields and values the plan request accepts; unknown fields are an error. */
const contextSchema = z
  .object({
    who: z.enum(WHO).nullable().default(null),
    size: z.number().int().min(1).max(20).nullable().default(null),
    budget: z.enum(BUDGET).nullable().default(null),
    when: z.enum(WHEN).nullable().default(null),
    distance: z.enum(DISTANCE).nullable().default(null),
    energy: z.enum(ENERGY).nullable().default(null),
  })
  .strict();

const expectSchema = z
  .object({
    /** Highest price level a main stop may have. */
    maxPriceLevel: z.number().int().min(0).max(MAX_PRICE_LEVEL).optional(),
    day: z.enum(EXPECT_DAYS).optional(),
    /** First and last planned times must fall inside; `to` before `from` means past midnight. */
    timeWindow: z.object({ from: clock, to: clock }).strict().optional(),
    /** Longest allowed trip between two stops, any mode. */
    maxLegMinutes: z.number().int().positive().optional(),
    /** Longest allowed time on foot within one trip. */
    maxWalkLegMinutes: z.number().int().positive().optional(),
    minStops: z.number().int().positive().optional(),
    mustDecline: z.boolean().optional(),
    /** Constraints in the request that no check covers (group size, diet); listed in the report. */
    unchecked: z.array(text(120)).default([]),
    notes: text(400),
  })
  .strict();

export const evalCaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use a lowercase slug"),
    request: text(500),
    /** City picker value; anything outside the supported list becomes Zurich in the app. */
    location: z.string().max(80).default("Zurich"),
    context: contextSchema.default({ who: null, size: null, budget: null, when: null, distance: null, energy: null }),
    tags: z.array(z.enum(CASE_TAGS)).default([]),
    expect: expectSchema,
  })
  .strict();

export const evalCasesSchema = z.array(evalCaseSchema).refine((cases) => new Set(cases.map((c) => c.id)).size === cases.length, "Case ids must be unique");

export type EvalCase = z.infer<typeof evalCaseSchema>;
export type EvalCaseInput = z.input<typeof evalCaseSchema>;
export type EvalExpect = EvalCase["expect"];
