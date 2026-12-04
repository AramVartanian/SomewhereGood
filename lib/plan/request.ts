import { z } from "zod";
import { toCityId } from "./cities";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO } from "./types";

export const planRequestSchema = z.object({
  request: z.string().trim().min(3).max(500),
  // Only cities from the picker list; anything else becomes Zurich.
  location: z.string().max(80).optional().transform(toCityId),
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
  previousSearchId: z.string().uuid().optional(),
  pinnedPlaceIds: z.array(z.string().min(1).max(200)).max(6).optional(),
});

export type ValidPlanRequest = z.infer<typeof planRequestSchema>;

// The day helpers live in a module without zod, so client components can use them too.
export { localDay, plannedJsDay, weekdayName } from "./day";
