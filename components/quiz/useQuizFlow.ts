"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { track } from "@/lib/analytics";
import { extractContext, mergeExtracted } from "@/lib/plan/extract";
import type { Vibe } from "@/lib/plan/options";
import { answersToContext, answersToRequest, DEFAULT_SIZE, EMPTY_ANSWERS, skipAnswer, type QuizAnswers } from "@/lib/plan/quiz";
import { browserStorage, loadCity, startPlan } from "@/lib/plan/url";
import { customKey, isAnswered, skipKey, type Question, type SingleKey } from "./questions";

const AUTO_ADVANCE_MS = 220;

const STICKY_HEADER_PX = 64;

/** Brings the progress bar into view only when it has scrolled away, so a card that already fits never jumps. */
function scrollToQuestionIfHidden(el: HTMLElement | null) {
  if (!el) return;
  const { top } = el.getBoundingClientRect();
  if (top < STICKY_HEADER_PX || top > window.innerHeight) el.scrollIntoView({ block: "start" });
}

/** Which question is showing, which way we last moved, and where focus and scroll go on a change. */
function useStepNavigation(total: number) {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const topRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirstRender = useRef(true);

  // The current question takes focus, so screen readers start there. Later questions also sit at the top of the screen.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    if (!isFirstRender.current) scrollToQuestionIfHidden(topRef.current);
    isFirstRender.current = false;
  }, [step]);

  const goTo = (target: number) => {
    setDirection(target > step ? 1 : -1);
    setStep(Math.min(Math.max(target, 0), total - 1));
  };
  return { step, direction, topRef, headingRef, goTo, setStep, setDirection };
}

/** Hands the finished answers to /plan, once. */
function useFinish(source: string) {
  const router = useRouter();
  const isFinishing = useRef(false);
  return (final: QuizAnswers) => {
    if (isFinishing.current) return;
    isFinishing.current = true;
    track("search_started", { source });
    // What the last step's own words say (day, group size, amount) wins over the taps, like on the start page.
    const context = mergeExtracted(answersToContext(final), extractContext(final.extra, new Date()));
    router.push(startPlan(answersToRequest(final), loadCity(browserStorage()), context, browserStorage()));
  };
}

export function useQuizFlow(questions: Question[], source: string) {
  const nav = useStepNavigation(questions.length);
  const finish = useFinish(source);
  const [answers, setAnswers] = useState<QuizAnswers>(EMPTY_ANSWERS);
  const { step } = nav;
  const q = questions[step];
  const isLast = step === questions.length - 1;
  const key = customKey(q);

  const advance = (current: QuizAnswers) => (isLast ? finish(current) : nav.goTo(step + 1));
  const next = () => {
    if (!isAnswered(q, answers)) return;
    // The people question shows a default; moving on confirms it.
    advance(q.kind === "size" && answers.size === null ? { ...answers, size: DEFAULT_SIZE } : answers);
  };
  const skip = () => {
    const skipKeyOfQuestion = skipKey(q);
    const skipped = skipKeyOfQuestion ? skipAnswer(answers, skipKeyOfQuestion) : answers;
    setAnswers(skipped);
    advance(skipped);
  };
  /** Picking a tile on a single-choice question moves on by itself. */
  const pickOne = (k: SingleKey, value: string) => {
    setAnswers((a) => ({ ...a, [k]: value, custom: { ...a.custom, [k]: "" } }));
    if (isLast) return;
    setTimeout(() => {
      nav.setDirection(1);
      nav.setStep((s) => (s === step ? s + 1 : s));
    }, AUTO_ADVANCE_MS);
  };
  const setCustom = (text: string) => {
    if (!key) return;
    // Own words replace a tile on single-choice questions; on multi-choice they add to the picks.
    setAnswers((a) => ({ ...a, ...(q.kind === "one" && text.trim() ? { [q.key]: null } : {}), custom: { ...a.custom, [key]: text } }));
  };
  const toggleVibe = (value: Vibe) =>
    setAnswers((a) => ({ ...a, vibes: a.vibes.includes(value) ? a.vibes.filter((v) => v !== value) : [...a.vibes, value] }));
  const setSize = (size: number) => setAnswers((a) => ({ ...a, size }));
  const setExtra = (extra: string) => setAnswers((a) => ({ ...a, extra }));

  return { ...nav, q, answers, isLast, customText: key ? (answers.custom[key] ?? "") : "", next, skip, pickOne, setCustom, toggleVibe, setSize, setExtra };
}

export type QuizFlow = ReturnType<typeof useQuizFlow>;
