"use client";

import { Quiz } from "./Quiz";
import { FLOW_QUESTIONS } from "./questions";

/** The guided start: one question per screen, quick answers, an own-words field and a skip on each. */
export function FlowQuiz({ onExit }: { onExit?: () => void }) {
  return <Quiz questions={FLOW_QUESTIONS} source="flow" finishLabel="Make my plan" onExit={onExit} />;
}
