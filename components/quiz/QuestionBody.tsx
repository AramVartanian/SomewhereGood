"use client";

import { useMemo } from "react";
import { UnderstoodLine } from "@/components/landing/UnderstoodLine";
import { extractContext } from "@/lib/plan/extract";
import { VIBE_OPTIONS } from "@/lib/plan/options";
import { DEFAULT_SIZE } from "@/lib/plan/quiz";
import { CustomField, OptionButton, OptionGrid, SizeStepper } from "./QuestionFields";
import type { QuizFlow } from "./useQuizFlow";

const MAX_EXTRA_LENGTH = 300;

/** The last step's own words, with the day, group size and amount we read from them shown underneath. */
function ExtraField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const typed = useMemo(() => extractContext(value, new Date()), [value]);
  return (
    <>
      <textarea
        value={value}
        maxLength={MAX_EXTRA_LENGTH}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Example: My mum can't walk far, it'll probably rain, my friend is vegan."
        aria-label="Anything else"
        className="min-h-28 w-full sm:min-h-44 resize-none rounded-control border-[1.5px] border-line bg-paper p-3.5 text-base placeholder:italic placeholder:text-muted focus:border-red focus:outline-none"
      />
      <UnderstoodLine extracted={typed} className="mt-2" />
    </>
  );
}

/** The answer controls for the current question. */
export function QuestionBody({ flow }: { flow: QuizFlow }) {
  const { q, answers, customText, next, pickOne, setCustom, toggleVibe, setSize, setExtra } = flow;
  if (q.kind === "size") return <SizeStepper value={answers.size ?? DEFAULT_SIZE} onChange={setSize} />;
  if (q.kind === "text") return <ExtraField value={answers.extra} onChange={setExtra} />;
  return (
    <>
      <OptionGrid count={q.kind === "one" ? q.options.length : VIBE_OPTIONS.length}>
        {q.kind === "one"
          ? q.options.map((o) => <OptionButton key={o.value} option={o} selected={answers[q.key] === o.value} onClick={() => pickOne(q.key, o.value)} />)
          : VIBE_OPTIONS.map((o) => <OptionButton key={o.value} option={o} selected={answers.vibes.includes(o.value)} onClick={() => toggleVibe(o.value)} />)}
      </OptionGrid>
      <CustomField value={customText} placeholder={q.placeholder} onChange={setCustom} onSubmit={next} />
    </>
  );
}
