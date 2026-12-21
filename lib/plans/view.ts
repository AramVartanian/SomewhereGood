import { planMessage, type ChatMessage } from "@/lib/plan/state";
import type { Plan } from "@/lib/plan/types";
import type { OpenedPlan, OpenedVersion } from "./types";

export interface PlanView {
  sets: Plan[];
  index: number;
  chat: ChatMessage[];
}

/** An older version before its places are read: title, day and what the agent said. */
function unopened(version: OpenedVersion, opened: OpenedPlan): Plan {
  return {
    searchId: version.searchId,
    request: opened.request,
    location: opened.location,
    title: version.title,
    needs: [],
    reply: version.reply,
    followUps: version.followUps,
    dayName: version.dayName,
    timeline: [],
    sections: [],
    legs: [],
    unopened: true,
  };
}

/** The plan as the page shows it, newest version in front. Versions the page already has in full stay as they are. */
export function viewOf(opened: OpenedPlan, known: readonly Plan[] = []): PlanView {
  const full = new Map(known.filter((p) => !p.unopened).map((p) => [p.searchId, p]));
  const sets = opened.versions.map((v) => full.get(v.searchId) ?? v.plan ?? unopened(v, opened));
  const chat = opened.versions.flatMap((v, i): ChatMessage[] => [...(v.asked ? [{ role: "user" as const, text: v.asked }] : []), planMessage(sets[i])]);
  return { sets, index: Math.max(0, sets.length - 1), chat };
}

/** True when the server has a version this page does not show yet. */
export function hasNews(opened: OpenedPlan, known: readonly Plan[]): boolean {
  const ids = new Set(known.map((p) => p.searchId));
  return opened.versions.some((v) => !ids.has(v.searchId));
}
