"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import { VIBE_OPTIONS } from "@/lib/plan/options";
import { answersToContext, answersToRequest, DEFAULT_SIZE, EMPTY_ANSWERS, skipAnswer, type QuizAnswers } from "@/lib/plan/quiz";
import { browserStorage, startPlan } from "@/lib/plan/url";
import { CustomField, OptionButton, OptionGrid, SizeStepper } from "./QuestionFields";
import { customKey, isAnswered, skipKey, type Question, type SingleKey } from "./questions";

const AUTO_ADVANCE_MS = 220;
const SLIDE_PX = 12;

interface QuizProps {
  questions: Question[];
  /** Analytics source for search_started. */
  source: string;
  finishLabel: string;
}

const QUIET_BUTTON = "press inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted transition-colors hover:text-ink";

export function Quiz({ questions, source, finishLabel }: QuizProps) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [answers, setAnswers] = useState<QuizAnswers>(EMPTY_ANSWERS);
  const topRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);
  const isFinishing = useRef(false);

  const q = questions[step];
  const total = questions.length;
  const isLast = step === total - 1;
  const key = customKey(q);
  const customText = key ? (answers.custom[key] ?? "") : "";
  const skippable = skipKey(q);

  // A new question takes focus and sits at the top of the screen, so nobody has to hunt for it.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    topRef.current?.scrollIntoView({ block: "start" });
  }, [step]);

  const finish = (final: QuizAnswers) => {
    if (isFinishing.current) return;
    isFinishing.current = true;
    track("search_started", { source });
    router.push(startPlan(answersToRequest(final), "Zurich", answersToContext(final), browserStorage()));
  };
  const goTo = (target: number) => {
    setDirection(target > step ? 1 : -1);
    setStep(target);
  };
  const advance = (current: QuizAnswers) => {
    if (isLast) finish(current);
    else goTo(step + 1);
  };
  const next = () => {
    if (!isAnswered(q, answers)) return;
    // The people question shows a default; moving on confirms it.
    advance(q.kind === "size" && answers.size === null ? { ...answers, size: DEFAULT_SIZE } : answers);
  };
  const skip = () => {
    const skipped = skippable ? skipAnswer(answers, skippable) : answers;
    setAnswers(skipped);
    advance(skipped);
  };
  /** Picking a tile on a single-choice question moves on by itself. */
  const pickOne = (k: SingleKey, value: string) => {
    setAnswers((a) => ({ ...a, [k]: value, custom: { ...a.custom, [k]: "" } }));
    if (isLast) return;
    setTimeout(() => {
      setDirection(1);
      setStep((s) => (s === step ? s + 1 : s));
    }, AUTO_ADVANCE_MS);
  };
  const setCustom = (text: string) => {
    if (!key) return;
    // Own words replace a tile on single-choice questions; on multi-choice they add to the picks.
    setAnswers((a) => ({ ...a, ...(q.kind === "one" && text.trim() ? { [q.key]: null } : {}), custom: { ...a.custom, [key]: text } }));
  };
  const toggleVibe = (value: (typeof VIBE_OPTIONS)[number]["value"]) =>
    setAnswers((a) => ({ ...a, vibes: a.vibes.includes(value) ? a.vibes.filter((v) => v !== value) : [...a.vibes, value] }));

  // Single-choice questions advance on tap; Next only appears once the user types their own answer.
  const showNext = q.kind !== "one" || customText.trim().length > 0;
  const stepFrom = { "--step-from": `${direction * SLIDE_PX}px` } as CSSProperties;

  return (
    <main className="mx-auto max-w-[880px] px-5 pb-16">
      <div ref={topRef} className="scroll-mt-20 pt-6">
        <div className="flex items-center gap-3">
          <div
            className="h-1 flex-1 overflow-hidden rounded bg-line"
            role="progressbar"
            aria-label="Progress"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuetext={`Step ${step + 1} of ${total}`}
          >
            <i className="block h-full origin-left bg-red transition-transform duration-200 ease-out motion-reduce:transition-none" style={{ transform: `scaleX(${(step + 1) / total})` }} />
          </div>
          <p className="text-sm font-medium tabular-nums text-muted" aria-hidden="true">
            Step {step + 1} of {total}
          </p>
        </div>
      </div>

      <div key={step} className="animate-step mt-8" style={stepFrom}>
        <h1 ref={headingRef} tabIndex={-1} className="t-title scroll-mt-24 focus:outline-none">
          {q.title}
        </h1>
        <p className="mb-6 mt-1.5 text-base text-muted">{q.hint}</p>

        {q.kind === "one" && (
          <>
            <OptionGrid>
              {q.options.map((o) => (
                <OptionButton key={o.value} option={o} selected={answers[q.key] === o.value} onClick={() => pickOne(q.key, o.value)} />
              ))}
            </OptionGrid>
            <CustomField value={customText} placeholder={q.placeholder} onChange={setCustom} onSubmit={next} />
          </>
        )}
        {q.kind === "multi" && (
          <>
            <OptionGrid>
              {VIBE_OPTIONS.map((o) => (
                <OptionButton key={o.value} option={o} selected={answers.vibes.includes(o.value)} onClick={() => toggleVibe(o.value)} />
              ))}
            </OptionGrid>
            <CustomField value={customText} placeholder={q.placeholder} onChange={setCustom} onSubmit={next} />
          </>
        )}
        {q.kind === "size" && <SizeStepper value={answers.size ?? DEFAULT_SIZE} onChange={(size) => setAnswers((a) => ({ ...a, size }))} />}
        {q.kind === "text" && (
          <textarea
            value={answers.extra}
            maxLength={300}
            onChange={(e) => setAnswers((a) => ({ ...a, extra: e.target.value }))}
            placeholder="e.g. My mum can't walk far, it'll probably rain, my friend is vegan."
            aria-label="Anything else"
            className="min-h-[110px] w-full rounded-2xl border-[1.5px] border-line bg-paper p-3.5 text-base focus:border-red focus:outline-none"
          />
        )}
      </div>

      <div className="mt-9 flex min-h-12 items-center justify-between gap-2">
        {step === 0 ? (
          <Link href="/" className={`${QUIET_BUTTON} -ml-3`}>
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Back
          </Link>
        ) : (
          <button type="button" onClick={() => goTo(step - 1)} className={`${QUIET_BUTTON} -ml-3`}>
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Back
          </button>
        )}
        <div className="flex items-center gap-1">
          {skippable && (
            <button type="button" onClick={skip} className={QUIET_BUTTON}>
              Skip
            </button>
          )}
          {showNext && (
            <button
              type="button"
              onClick={next}
              disabled={!isAnswered(q, answers)}
              className="press inline-flex min-h-12 items-center gap-2 rounded-full bg-red px-7 text-base font-semibold text-white transition-colors hover:bg-red-dark disabled:opacity-40"
            >
              {isLast ? finishLabel : "Next"} <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
