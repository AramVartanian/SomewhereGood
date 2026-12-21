import "server-only";
import { z } from "zod";
import { BUDGET, DISTANCE, ENERGY, WHEN, WHO } from "@/lib/plan/types";
import { kv } from "@/lib/redis";
import { skeletonSchema } from "@/lib/share/store";
import { NO_PREFS, type PlanPrefs, type PlanRun, type StoredPlan, type StoredVersion } from "./types";

const DAY_S = 24 * 60 * 60;
/** Every finished plan is kept this long without the visitor doing anything. */
export const RECENT_TTL_S = 30 * DAY_S;
/** A plan the visitor saved. */
export const KEPT_TTL_S = 365 * DAY_S;
const RUN_TTL_S = 60 * 60;
const STOP_TTL_S = 2 * 60;
/** The server ends a run after 60 seconds. */
const MAX_RUN_MS = 75_000;
/** Older versions are dropped first. */
export const MAX_VERSIONS = 10;
const MAX_BOOKED = 40;

const planKey = (id: string) => `saved:${id}`;
const prefsKey = (id: string) => `saved-prefs:${id}`;
const runKey = (id: string) => `saved-run:${id}`;
/** Every search id of the plan, also of failed runs and dropped versions, so Delete reaches all of them. */
const logKey = (id: string) => `saved-log:${id}`;
/** Set by Delete, so a run that is still going leaves nothing behind. */
const goneKey = (id: string) => `saved-gone:${id}`;
const stopKey = (runId: string) => `saved-stop:${runId}`;

const text = z.string().max(4_000);
const versionSchema = z.object({
  searchId: z.string(),
  asked: text.nullable(),
  skeleton: skeletonSchema,
  reply: text,
  needs: z.array(text),
  followUps: z.array(z.object({ question: text, options: z.array(text) })),
  steps: z.array(z.object({ id: text, text })),
  placesChecked: z.number().int().nonnegative(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  walkLimit: z.union([z.object({ kind: z.literal("minutes"), minutes: z.number() }), z.object({ kind: z.literal("vague") })]).nullish(),
});
const planSchema = z.object({
  version: z.literal(1),
  request: text,
  ownWords: z.boolean(),
  location: text,
  context: z.object({
    who: z.enum(WHO).nullable(),
    size: z.number().nullable(),
    budget: z.enum(BUDGET).nullable(),
    budgetChf: z.number().nullish(),
    when: z.enum(WHEN).nullable(),
    distance: z.enum(DISTANCE).nullable(),
    energy: z.enum(ENERGY).nullable(),
  }),
  versions: z.array(versionSchema),
});
const prefsSchema = z.object({ kept: z.boolean(), booked: z.array(z.string()).max(MAX_BOOKED) });

function ttlFor(prefs: PlanPrefs): number {
  return prefs.kept ? KEPT_TTL_S : RECENT_TTL_S;
}

export async function loadStoredPlan(id: string): Promise<StoredPlan | null> {
  const parsed = planSchema.safeParse(await kv().get<unknown>(planKey(id)));
  return parsed.success ? parsed.data : null;
}

export async function loadPrefs(id: string): Promise<PlanPrefs> {
  const parsed = prefsSchema.safeParse(await kv().get<unknown>(prefsKey(id)));
  return parsed.success ? parsed.data : NO_PREFS;
}

/** The last run that has not become a version. One that says it runs longer than any can was cut off. */
export async function loadRun(id: string, now: number = Date.now()): Promise<PlanRun | null> {
  const run = await kv().get<PlanRun>(runKey(id));
  const isCutOff = run?.status === "running" && now - run.startedAt > MAX_RUN_MS;
  return run && isCutOff ? { ...run, status: "failed", code: "timeout" } : run;
}

export async function isGone(id: string): Promise<boolean> {
  return (await kv().get<boolean>(goneKey(id))) === true;
}

const logSchema = z.array(z.string()).catch([]);

async function loadLog(id: string): Promise<string[]> {
  return logSchema.parse(await kv().get<unknown>(logKey(id)));
}

/** Remembers that the log holds a row for this plan. */
export async function noteSearch(id: string, searchId: string): Promise<void> {
  await kv().set(logKey(id), [...new Set([...(await loadLog(id)), searchId])], KEPT_TTL_S);
}

/** From here on nothing is written for the plan any more. Returns every search id it ever had. */
export async function startRemoval(id: string): Promise<string[]> {
  await kv().set(goneKey(id), true, RUN_TTL_S);
  await requestStop(id);
  const [plan, log] = await Promise.all([loadStoredPlan(id), loadLog(id)]);
  return [...new Set([...log, ...(plan?.versions.map((v) => v.searchId) ?? [])])];
}

export async function saveRun(id: string, run: PlanRun): Promise<void> {
  if (await isGone(id)) return;
  await kv().set(runKey(id), run, RUN_TTL_S);
}

/** Makes sure there is a record for a run to finish into. An earlier version list stays. */
export async function openRecord(id: string, start: Omit<StoredPlan, "version" | "versions">): Promise<void> {
  // Planning it again after a delete is a new start.
  await kv().remove(goneKey(id));
  if (await loadStoredPlan(id)) return;
  await kv().set(planKey(id), { version: 1, ...start, versions: [] } satisfies StoredPlan, RECENT_TTL_S);
}

/**
 * Adds a finished version. False when the plan is gone: the visitor deleted it
 * while the run was still going, and it must not come back.
 */
export async function addVersion(id: string, version: StoredVersion, context: StoredPlan["context"]): Promise<boolean> {
  const [plan, prefs] = await Promise.all([loadStoredPlan(id), loadPrefs(id)]);
  if (!plan || (await isGone(id))) return false;
  const versions = [...plan.versions, version].slice(-MAX_VERSIONS);
  await kv().set(planKey(id), { ...plan, context, versions } satisfies StoredPlan, ttlFor(prefs));
  await Promise.all([kv().expire(prefsKey(id), ttlFor(prefs)), kv().remove(runKey(id))]);
  return true;
}

/** Saves what the visitor set; null when there is no such plan. Saving or unsaving also changes how long the plan is kept. */
export async function updatePrefs(id: string, patch: Partial<PlanPrefs>): Promise<PlanPrefs | null> {
  if (!(await loadStoredPlan(id))) return null;
  const prefs: PlanPrefs = { ...(await loadPrefs(id)), ...patch };
  await Promise.all([kv().set(prefsKey(id), prefs, ttlFor(prefs)), kv().expire(planKey(id), ttlFor(prefs))]);
  if (await loadStoredPlan(id)) return prefs;
  // Deleted in the meantime: the settings must not stay behind.
  await kv().remove(prefsKey(id));
  return null;
}

export async function removeStoredPlan(id: string): Promise<void> {
  await kv().remove(planKey(id), prefsKey(id), runKey(id), logKey(id));
}

/** Asks the running update to stop. False when nothing is running. */
export async function requestStop(id: string): Promise<boolean> {
  const run = await loadRun(id);
  if (run?.status !== "running") return false;
  await kv().set(stopKey(run.runId), true, STOP_TTL_S);
  return true;
}

export async function isStopRequested(runId: string): Promise<boolean> {
  return (await kv().get<boolean>(stopKey(runId))) === true;
}
