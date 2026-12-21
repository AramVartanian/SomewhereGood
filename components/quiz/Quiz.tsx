"use client";

import type { CSSProperties } from "react";
import { QuestionBody } from "./QuestionBody";
import { QuizActions, QuizProgress } from "./QuizChrome";
import type { Question } from "./questions";
import { useQuizFlow } from "./useQuizFlow";

const SLIDE_PX = 12;

interface QuizProps {
  questions: Question[];
  /** Analytics source for search_started. */
  source: string;
  finishLabel: string;
  /** Set when the questions open inside another page (the start page photo): Back on the first question calls it. */
  onExit?: () => void;
}

export function Quiz({ questions, source, finishLabel, onExit }: QuizProps) {
  const flow = useQuizFlow(questions, source);
  const { q, step, direction, topRef, headingRef } = flow;
  const stepFrom = { "--step-from": `${direction * SLIDE_PX}px` } as CSSProperties;

  const Root = onExit ? "div" : "main";
  // A card on the city photo, both on the start page and on its own address.
  const card = "mx-auto flex w-full max-w-[640px] flex-col text-left text-ink card-panel p-5 sm:min-h-[620px] sm:p-10";

  return (
    <Root data-sticky-actions className={onExit ? "w-full pb-28 sm:pb-0" : "flex flex-1 flex-col px-4 pb-32 pt-6 sm:justify-center sm:px-6 sm:pb-[4vh]"}>
      <div className={card}>
        <div ref={topRef} className="scroll-mt-20 pt-6 sm:pt-0">
          <QuizProgress step={step} total={questions.length} />
        </div>
        <div key={step} className="animate-step mt-8 flex flex-col sm:mt-9 sm:flex-1" style={stepFrom}>
          <h1 ref={headingRef} tabIndex={-1} className="t-title scroll-mt-24 focus:outline-none">
            {q.title}
          </h1>
          <p className="mb-6 mt-1.5 text-base text-muted">{q.hint}</p>
          <QuestionBody flow={flow} />
        </div>
        <QuizActions flow={flow} finishLabel={finishLabel} onExit={onExit} />
      </div>
    </Root>
  );
}
