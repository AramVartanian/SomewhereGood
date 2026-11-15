"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { BUDGET_OPTIONS, ENERGY_OPTIONS, WHO_OPTIONS } from "@/lib/plan/options";
import { Quiz, WHEN_QUESTION, type Question } from "./Quiz";

/**
 * Version B: the whole entry is a click-through, one question per screen,
 * each with quick answers and an own-words field, ending with a free text.
 */
const FLOW_QUESTIONS: Question[] = [
  { kind: "one", key: "who", title: "Who's coming?", hint: "Tap one, or say it in your own words.", options: WHO_OPTIONS, placeholder: "e.g. my cousins from Berlin" },
  { kind: "size", title: "How many of you?", hint: "Including you." },
  WHEN_QUESTION,
  { kind: "one", key: "budget", title: "What's the budget?", hint: "Per person, roughly.", options: BUDGET_OPTIONS, placeholder: "e.g. around CHF 50" },
  { kind: "one", key: "energy", title: "How are you feeling?", hint: "We'll match the pace.", options: ENERGY_OPTIONS, placeholder: "e.g. slow start, big night" },
  { kind: "multi", title: "What are you into?", hint: "Pick as many as you like.", placeholder: "e.g. street art, natural wine" },
  {
    kind: "text",
    title: "Tell us a bit more",
    hint: "Anything that helps: a favourite area, food you love, a birthday, someone who hates walking.",
  },
];

export function FlowQuiz() {
  // The flow is the landing page in version B, so it counts the landing view.
  useEffect(() => {
    track("landing_view", { entry: "flow" });
  }, []);
  return <Quiz questions={FLOW_QUESTIONS} source="flow" finishLabel="Make my plan" />;
}
