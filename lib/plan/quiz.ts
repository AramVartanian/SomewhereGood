import {
  BUDGET_OPTIONS,
  DISTANCE_OPTIONS,
  DURATION_OPTIONS,
  ENERGY_OPTIONS,
  labelOf,
  VIBE_OPTIONS,
  WHO_OPTIONS,
  type Duration,
  type Vibe,
} from "./options";
import type { Budget, Distance, Energy, PlanContext, Who } from "./types";

export interface QuizAnswers {
  who: Who | null;
  size: number;
  budget: Budget | null;
  duration: Duration | null;
  distance: Distance | null;
  vibes: Vibe[];
  energy: Energy | null;
  extra: string;
}

export const EMPTY_ANSWERS: QuizAnswers = { who: null, size: 2, budget: null, duration: null, distance: null, vibes: [], energy: null, extra: "" };

/** Same wording as the prototype, so the planner gets a natural request. */
export function answersToRequest(a: QuizAnswers): string {
  const parts = [
    `${labelOf(WHO_OPTIONS, a.who) ?? "Friends"}, ${a.size} ${a.size === 1 ? "person" : "people"}.`,
    a.budget && `Budget per person: ${labelOf(BUDGET_OPTIONS, a.budget)}.`,
    a.duration && `Time: ${labelOf(DURATION_OPTIONS, a.duration)}.`,
    a.distance && `Max travel: ${labelOf(DISTANCE_OPTIONS, a.distance)}.`,
    a.vibes.length > 0 && `Into: ${a.vibes.map((v) => labelOf(VIBE_OPTIONS, v)?.toLowerCase()).join(", ")}.`,
    a.energy && `Energy: ${labelOf(ENERGY_OPTIONS, a.energy)}.`,
    a.extra.trim(),
  ];
  return parts.filter(Boolean).join(" ").slice(0, 500);
}

export function answersToContext(a: QuizAnswers): PlanContext {
  return {
    who: a.who,
    size: a.size,
    budget: a.budget,
    when: a.duration === "16" ? "weekend" : null,
    distance: a.distance,
    energy: a.energy,
  };
}
