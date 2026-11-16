"use client";

import { VIBE_OPTIONS } from "@/lib/plan/options";
import { DEFAULT_SIZE } from "@/lib/plan/quiz";
import { CustomField, OptionButton, OptionGrid, SizeStepper } from "./QuestionFields";
import type { QuizFlow } from "./useQuizFlow";

const MAX_EXTRA_LENGTH = 300;

/** The answer controls for the current question. */
export function QuestionBody({ flow }: { flow: QuizFlow }) {
  const { q, answers, customText, next, pickOne, setCustom, toggleVibe, setSize, setExtra } = flow;
  if (q.kind === "size") return <SizeStepper value={answers.size ?? DEFAULT_SIZE} onChange={setSize} />;
  if (q.kind === "text") {
    return (
      <textarea
        value={answers.extra}
        maxLength={MAX_EXTRA_LENGTH}
        onChange={(e) => setExtra(e.target.value)}
        placeholder="e.g. My mum can't walk far, it'll probably rain, my friend is vegan."
        aria-label="Anything else"
        className="min-h-28 w-full sm:min-h-44 resize-none rounded-2xl border-[1.5px] border-line bg-paper p-3.5 text-base focus:border-red focus:outline-none"
      />
    );
  }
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
