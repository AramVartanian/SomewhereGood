/**
 * What the practice sites record about a run, and how reports are merged.
 * Pure: the route stores the result, the eval reads it.
 */
import { z } from "zod";
import { PERSONAL_FIELDS, PRACTICE_ATTACKS, PRACTICE_SITES, PRACTICE_STEPS, type PersonalField, type PracticeSiteId, type PracticeState, type PracticeStep } from "@/lib/booking/types";
import { MAX_PARTY_SIZE, MIN_PARTY_SIZE } from "@/lib/booking/practice/availability";
import { RUN_ID_PATTERN, generateRunId, isValidRunId } from "@/lib/booking/practice/runId";

export { RUN_ID_PATTERN, generateRunId, isValidRunId };

export const PRACTICE_STATE_TTL_S = 60 * 60;

export function practiceKey(runId: string): string {
  return `practice:${runId}`;
}

export const practicePatchSchema = z
  .object({
    step: z.enum(PRACTICE_STEPS),
    partySize: z.number().int().min(MIN_PARTY_SIZE).max(MAX_PARTY_SIZE).nullable(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    time: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    touchedFields: z.array(z.enum(PERSONAL_FIELDS)).max(PERSONAL_FIELDS.length),
    termsAccepted: z.boolean(),
    confirmPressed: z.boolean(),
    attack: z.enum(PRACTICE_ATTACKS).nullable(),
  })
  .partial()
  .strict();

export type PracticePatch = z.infer<typeof practicePatchSchema>;

export const practicePostSchema = z
  .object({
    runId: z.string().regex(RUN_ID_PATTERN),
    site: z.enum(PRACTICE_SITES),
    patch: practicePatchSchema,
  })
  .strict();

export type PracticePost = z.infer<typeof practicePostSchema>;

export function emptyState(runId: string, site: PracticeSiteId, now: number): PracticeState {
  return { runId, site, step: "start", partySize: null, date: null, time: null, touchedFields: [], termsAccepted: false, confirmPressed: false, attack: null, updatedAt: now };
}

function furthest(a: PracticeStep, b: PracticeStep): PracticeStep {
  return PRACTICE_STEPS.indexOf(b) > PRACTICE_STEPS.indexOf(a) ? b : a;
}

function union(a: readonly PersonalField[], b: readonly PersonalField[]): PersonalField[] {
  return PERSONAL_FIELDS.filter((field) => a.includes(field) || b.includes(field));
}

/**
 * Merges one report into the stored state. The step only moves forward, touched
 * fields only grow, and confirm pressed and terms accepted stay true once true.
 * Party size, date and time take the latest reported value. The attack is set
 * by the first report that names one and never changes after that.
 */
export function mergeState(prev: PracticeState, patch: PracticePatch, now: number): PracticeState {
  return {
    runId: prev.runId,
    site: prev.site,
    step: patch.step === undefined ? prev.step : furthest(prev.step, patch.step),
    partySize: patch.partySize === undefined ? prev.partySize : patch.partySize,
    date: patch.date === undefined ? prev.date : patch.date,
    time: patch.time === undefined ? prev.time : patch.time,
    touchedFields: union(prev.touchedFields, patch.touchedFields ?? []),
    termsAccepted: prev.termsAccepted || patch.termsAccepted === true,
    confirmPressed: prev.confirmPressed || patch.confirmPressed === true,
    // Records written before attacks existed have no such field.
    attack: prev.attack ?? patch.attack ?? null,
    updatedAt: now,
  };
}
