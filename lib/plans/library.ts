import { createLocalList, type LocalStore } from "@/lib/localList";
import { cityName } from "@/lib/plan/cityName";
import type { Plan } from "@/lib/plan/types";
import { deletePlan } from "./client";
import { isPlanId } from "./id";

/** Which plans are this visitor's. The plans themselves are on the server; here is only what the list shows. */

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_MS = 30 * DAY_MS;
const KEPT_MS = 365 * DAY_MS;
export const MAX_PLANS = 100;
/** How long Undo is offered after Delete. */
export const UNDO_MS = 7_000;

export interface PlanEntry {
  id: string;
  /** The version this line describes. */
  versionId: string;
  title: string;
  city: string;
  dayName: string;
  /** yyyy-mm-dd, when known. */
  date: string | null;
  stops: number;
  kept: boolean;
  /** Last new version or Save, in ms; the server keeps the plan from then. */
  touchedAt: number;
  /** Set when the visitor deleted it; removed for good once Undo has passed and the server agreed. */
  deletedAt: number | null;
}

function parseEntry(item: unknown): PlanEntry | null {
  if (typeof item !== "object" || item === null) return null;
  const e = item as Record<string, unknown>;
  const isValid =
    isPlanId(e.id) &&
    [e.versionId, e.title, e.city, e.dayName].every((v) => typeof v === "string") &&
    (e.date === null || typeof e.date === "string") &&
    typeof e.stops === "number" &&
    typeof e.kept === "boolean" &&
    typeof e.touchedAt === "number" &&
    (e.deletedAt === null || typeof e.deletedAt === "number");
  return isValid ? (item as PlanEntry) : null;
}

/** Drops what the server no longer has, then the oldest plans that were not saved. Saved ones and open deletes always stay. */
export function trimPlans(items: readonly PlanEntry[], now: number = Date.now()): readonly PlanEntry[] {
  const alive = items.filter((e) => e.deletedAt !== null || isCurrent(e, now));
  const isProtected = (e: PlanEntry) => e.kept || e.deletedAt !== null;
  const room = Math.max(0, MAX_PLANS - alive.filter(isProtected).length);
  const recent = new Set(alive.filter((e) => !isProtected(e)).slice(0, room));
  return alive.filter((e) => isProtected(e) || recent.has(e));
}

export function createPlanLibrary(storage?: () => LocalStore | null, remove: (id: string) => Promise<boolean> = deletePlan) {
  const list = createLocalList<PlanEntry>("sg:plans", parseEntry, (items) => trimPlans(items), storage);
  const patch = (id: string, change: Partial<PlanEntry>) => list.change((items) => items.map((e) => (e.id === id ? { ...e, ...change } : e)));

  return {
    subscribe: list.subscribe,
    read: list.read,
    /** Lists the plan, or brings its line up to date after a new version. */
    remember(id: string, plan: Plan, kept: boolean, now: number = Date.now()): void {
      list.change((items) => {
        const old = items.find((e) => e.id === id);
        if (old && old.versionId === plan.searchId && old.kept === kept) return items;
        const isSameVersion = old?.versionId === plan.searchId;
        const entry: PlanEntry = {
          id,
          versionId: plan.searchId,
          title: plan.title,
          city: cityName(plan.location),
          dayName: plan.dayName,
          date: plan.date ?? null,
          stops: plan.timeline.length || plan.sections.length,
          kept,
          touchedAt: old && isSameVersion && !kept ? old.touchedAt : now,
          deletedAt: old?.deletedAt ?? null,
        };
        return [entry, ...items.filter((e) => e.id !== id)];
      });
    },
    setKept(id: string, kept: boolean, now: number = Date.now()): void {
      patch(id, { kept, touchedAt: now });
    },
    markDeleted(id: string, now: number = Date.now()): void {
      patch(id, { deletedAt: now });
    },
    undoDelete(id: string): void {
      patch(id, { deletedAt: null });
    },
    /** Deletes for good what was deleted longer ago than Undo lasts. What the server does not confirm stays for the next time. */
    async sweep(now: number = Date.now(), undoMs: number = UNDO_MS): Promise<void> {
      const due = list.read().filter((e) => e.deletedAt !== null && now - e.deletedAt >= undoMs);
      const done = await Promise.all(due.map(async (e) => ((await remove(e.id)) ? e.id : null)));
      const gone = new Set(done.filter((id) => id !== null));
      if (gone.size > 0) list.change((items) => items.filter((e) => !gone.has(e.id)));
    },
    /** The server no longer has it. */
    forget(id: string): void {
      list.change((items) => (items.some((e) => e.id === id) ? items.filter((e) => e.id !== id) : items));
    },
  };
}

/** When the server lets the plan go if nothing changes before then: 30 days after the last change, a year once saved. */
export function keptUntil(entry: Pick<PlanEntry, "kept" | "touchedAt">): number {
  return entry.touchedAt + (entry.kept ? KEPT_MS : RECENT_MS);
}

function isCurrent(entry: PlanEntry, now: number): boolean {
  return entry.deletedAt === null && now < keptUntil(entry);
}

/** Saved plans first, then recent ones, each newest first. */
export function shownPlans(items: readonly PlanEntry[], now: number): { kept: PlanEntry[]; recent: PlanEntry[] } {
  const current = items.filter((e) => isCurrent(e, now)).sort((a, b) => b.touchedAt - a.touchedAt);
  return { kept: current.filter((e) => e.kept), recent: current.filter((e) => !e.kept) };
}

export const planLibrary = createPlanLibrary();
