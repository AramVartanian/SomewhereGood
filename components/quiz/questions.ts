import { BUDGET_OPTIONS, DISTANCE_OPTIONS, ENERGY_OPTIONS, WHEN_OPTIONS, WHO_OPTIONS, type Option } from "@/lib/plan/options";
import { type CustomKey, type QuizAnswers, type SkippableKey } from "@/lib/plan/quiz";

export type SingleKey = "who" | "when" | "budget" | "duration" | "distance" | "energy";

export type Question =
  | { kind: "one"; key: SingleKey; title: string; hint: string; options: Option<string>[]; placeholder: string }
  | { kind: "size"; title: string; hint: string }
  | { kind: "multi"; title: string; hint: string; placeholder: string }
  | { kind: "text"; title: string; hint: string };

/** The questions of the guided start, in order. */
export const FLOW_QUESTIONS: Question[] = [
  { kind: "one", key: "who", title: "Who's coming?", hint: "Tap one, or say it in your own words.", options: WHO_OPTIONS, placeholder: "Example: my cousins from Berlin" },
  { kind: "size", title: "How many of you?", hint: "Including you." },
  { kind: "one", key: "when", title: "When is it happening?", hint: "So opening hours fit.", options: WHEN_OPTIONS, placeholder: "Example: Saturday afternoon" },
  { kind: "one", key: "budget", title: "What's the budget?", hint: "Per person, roughly.", options: BUDGET_OPTIONS, placeholder: "Example: around CHF 50" },
  { kind: "one", key: "distance", title: "How far can it be?", hint: "From the centre, one way.", options: DISTANCE_OPTIONS, placeholder: "Example: walking distance only" },
  { kind: "one", key: "energy", title: "How are you feeling?", hint: "We'll match the pace.", options: ENERGY_OPTIONS, placeholder: "Example: slow start, big night" },
  { kind: "multi", title: "What are you into?", hint: "Pick as many as you like.", placeholder: "Example: street art, natural wine" },
  {
    kind: "text",
    title: "Tell us a bit more",
    hint: "Anything that helps: a favourite area, food you love, a birthday, someone who hates walking.",
  },
];

/** Where the free-text answer of a question is kept, if it has one. */
export function customKey(q: Question): CustomKey | null {
  if (q.kind === "one") return q.key;
  if (q.kind === "multi") return "vibes";
  return null;
}

/** Which answer a skip clears. "Who's coming?" is the only question that cannot be skipped. */
export function skipKey(q: Question): SkippableKey | null {
  if (q.kind === "one") return q.key === "who" ? null : q.key;
  if (q.kind === "size") return "size";
  if (q.kind === "multi") return "vibes";
  return "extra";
}

/** Whether there is enough to move on with this question. */
export function isAnswered(q: Question, a: QuizAnswers): boolean {
  const key = customKey(q);
  const hasCustom = key ? Boolean(a.custom[key]?.trim()) : false;
  if (q.kind === "one") return a[q.key] !== null || hasCustom;
  if (q.kind === "multi") return a.vibes.length > 0 || hasCustom;
  return true;
}
