import { z } from "zod";
import { isPlanId } from "@/lib/plans/id";
import { parseLocation } from "./cities";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO } from "./types";

/** Typed text is at most 500; a change adds the picked answers and suggestions to it. */
const MAX_REQUEST_CHARS = 1200;

export const planRequestSchema = z.object({
  request: z.string().trim().min(3).max(MAX_REQUEST_CHARS),
  // A suggested city or a typed city name in a strict shape; Zurich when left out. Anything else is refused.
  location: z
    .string()
    .max(80)
    .optional()
    .transform((value, ctx) => {
      const location = parseLocation(value);
      if (location !== null) return location;
      ctx.addIssue({ code: "custom", message: "Not a city name" });
      return z.NEVER;
    }),
  context: z
    .object({
      who: z.enum(WHO).nullable().default(null),
      size: z.number().int().min(1).max(20).nullable().default(null),
      budget: z.enum(BUDGET).nullable().default(null),
      budgetChf: z.number().int().min(1).max(2000).nullable().optional(),
      when: z.enum(WHEN).nullable().default(null),
      distance: z.enum(DISTANCE).nullable().default(null),
      energy: z.enum(ENERGY).nullable().default(null),
    })
    .default({ who: null, size: null, budget: null, when: null, distance: null, energy: null }),
  planId: z.string().refine(isPlanId).optional(),
  ownWords: z.boolean().optional(),
  /** Names this run, so a page that lost its connection finds this one and not an older one. */
  runId: z.string().uuid().optional(),
  /** With a change: the first request, when the plan could not be kept before. */
  base: z.object({ request: z.string().trim().min(1).max(1200), ownWords: z.boolean() }).strict().optional(),
  asked: z.string().trim().min(1).max(500).optional(),
  previousSearchId: z.string().uuid().optional(),
  pinnedPlaceIds: z.array(z.string().min(1).max(200)).max(6).optional(),
});

export type ValidPlanRequest = z.infer<typeof planRequestSchema>;

// The day helpers live in a module without zod, so client components can use them too.
export { localDay, plannedJsDay, weekdayName } from "./day";
