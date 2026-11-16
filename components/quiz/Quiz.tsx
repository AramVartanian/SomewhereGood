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
}

export function Quiz({ questions, source, finishLabel }: QuizProps) {
  const flow = useQuizFlow(questions, source);
  const { q, step, direction, topRef, headingRef } = flow;
  const stepFrom = { "--step-from": `${direction * SLIDE_PX}px` } as CSSProperties;

  return (
    <main data-sticky-actions className="flex flex-1 flex-col px-5 pb-32 sm:justify-center sm:px-6 sm:pb-[4vh] sm:pt-2">
      <div className="mx-auto flex w-full max-w-[880px] flex-col sm:max-w-[640px] sm:min-h-[664px] sm:card-panel sm:p-10">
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
        <QuizActions flow={flow} finishLabel={finishLabel} />
      </div>
    </main>
  );
}
