import {
  BUDGET_OPTIONS,
  DISTANCE_OPTIONS,
  DURATION_OPTIONS,
  ENERGY_OPTIONS,
  labelOf,
  VIBE_OPTIONS,
  WHEN_OPTIONS,
  WHO_OPTIONS,
  type Duration,
  type Vibe,
} from "./options";
import type { Budget, Distance, Energy, PlanContext, When, Who } from "./types";

/** Questions that offer tiles plus a free-text answer of your own. */
export type CustomKey = "who" | "when" | "budget" | "duration" | "distance" | "vibes" | "energy";

export interface QuizAnswers {
  who: Who | null;
  /** Null once the person skipped the question: no group size is sent. */
  size: number | null;
  when: When | null;
  budget: Budget | null;
  duration: Duration | null;
  distance: Distance | null;
  vibes: Vibe[];
  energy: Energy | null;
  extra: string;
  /** Own words when no tile fits, e.g. "my cousins from Berlin". */
  custom: Partial<Record<CustomKey, string>>;
}

/** Shown on the people question until the person changes it. */
export const DEFAULT_SIZE = 2;

export const EMPTY_ANSWERS: QuizAnswers = {
  who: null,
  size: DEFAULT_SIZE,
  when: null,
  budget: null,
  duration: null,
  distance: null,
  vibes: [],
  energy: null,
  extra: "",
  custom: {},
};

const MAX_CUSTOM_LENGTH = 120;

function own(a: QuizAnswers, key: CustomKey): string | null {
  const text = a.custom[key]?.trim();
  return text ? text.slice(0, MAX_CUSTOM_LENGTH) : null;
}

/** A tile choice or the user's own words for one question. */
function answer(label: string | null, custom: string | null): string | null {
  return label ?? custom;
}

/** Same wording as the prototype, so the planner gets a natural request. */
export function answersToRequest(a: QuizAnswers): string {
  const who = answer(labelOf(WHO_OPTIONS, a.who), own(a, "who")) ?? "Friends";
  const when = answer(labelOf(WHEN_OPTIONS, a.when), own(a, "when"));
  const budget = answer(labelOf(BUDGET_OPTIONS, a.budget), own(a, "budget"));
  const time = answer(labelOf(DURATION_OPTIONS, a.duration), own(a, "duration"));
  const travel = answer(labelOf(DISTANCE_OPTIONS, a.distance), own(a, "distance"));
  const vibes = [...a.vibes.map((v) => labelOf(VIBE_OPTIONS, v)?.toLowerCase()), own(a, "vibes")].filter(Boolean);
  const energy = answer(labelOf(ENERGY_OPTIONS, a.energy), own(a, "energy"));
  const parts = [
    a.size === null ? `${who}.` : `${who}, ${a.size} ${a.size === 1 ? "person" : "people"}.`,
    when && `When: ${when}.`,
    budget && `Budget per person: ${budget}.`,
    time && `Time: ${time}.`,
    travel && `Max travel: ${travel}.`,
    vibes.length > 0 && `Into: ${vibes.join(", ")}.`,
    energy && `Energy: ${energy}.`,
    a.extra.trim(),
  ];
  return parts.filter(Boolean).join(" ").slice(0, 500);
}

export function answersToContext(a: QuizAnswers): PlanContext {
  return {
    who: a.who,
    size: a.size,
    budget: a.budget,
    when: a.when ?? (a.duration === "16" ? "weekend" : null),
    distance: a.distance,
    energy: a.energy,
  };
}

/** Every question except "who" can be skipped. */
export type SkippableKey = "size" | "when" | "budget" | "duration" | "distance" | "energy" | "vibes" | "extra";

/** A skipped question sends no value: its answer and its own words are cleared. */
export function skipAnswer(a: QuizAnswers, key: SkippableKey): QuizAnswers {
  const custom = Object.fromEntries(Object.entries(a.custom).filter(([k]) => k !== key));
  switch (key) {
    case "size":
      return { ...a, size: null };
    case "vibes":
      return { ...a, vibes: [], custom };
    case "extra":
      return { ...a, extra: "" };
    default:
      return { ...a, [key]: null, custom };
  }
}
