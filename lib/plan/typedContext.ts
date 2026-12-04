import { extractContext, mergeExtracted } from "./extract";
import type { ValidPlanRequest } from "./request";

/**
 * What the request text names (day, size, amount, who) wins over the settings,
 * so the planner sees what the page shows. On a refinement the request is only
 * the new message, so earlier settings stay as they were.
 */
export function withTypedContext(input: ValidPlanRequest, now: Date): ValidPlanRequest {
  const context = mergeExtracted(input.context, extractContext(input.request, now));
  return { ...input, context };
}
