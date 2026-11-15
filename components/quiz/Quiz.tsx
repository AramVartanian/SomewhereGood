"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Minus, Plus } from "lucide-react";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";
import { BUDGET_OPTIONS, DISTANCE_OPTIONS, DURATION_OPTIONS, ENERGY_OPTIONS, VIBE_OPTIONS, WHEN_OPTIONS, WHO_OPTIONS, type Option } from "@/lib/plan/options";
import { answersToContext, answersToRequest, EMPTY_ANSWERS, type CustomKey, type QuizAnswers } from "@/lib/plan/quiz";
import { browserStorage, startPlan } from "@/lib/plan/url";

const AUTO_ADVANCE_MS = 220;
const MIN_SIZE = 1;
const MAX_SIZE = 20;

type SingleKey = "who" | "when" | "budget" | "duration" | "distance" | "energy";

export type Question =
  | { kind: "one"; key: SingleKey; title: string; hint: string; options: Option<string>[]; placeholder: string }
  | { kind: "size"; title: string; hint: string }
  | { kind: "multi"; title: string; hint: string; placeholder: string }
  | { kind: "text"; title: string; hint: string };

/** The classic questionnaire behind "Answer a few quick questions". */
export const DEFAULT_QUESTIONS: Question[] = [
  { kind: "one", key: "who", title: "Who are you with?", hint: "Pick the group you're planning for.", options: WHO_OPTIONS, placeholder: "e.g. my cousins from Berlin" },
  { kind: "size", title: "How many people?", hint: "Including you." },
  { kind: "one", key: "budget", title: "Budget per person?", hint: "For the whole activity, roughly.", options: BUDGET_OPTIONS, placeholder: "e.g. around CHF 50" },
  { kind: "one", key: "duration", title: "How much time do you have?", hint: "We'll fit the suggestions to it.", options: DURATION_OPTIONS, placeholder: "e.g. Friday evening and Saturday morning" },
  { kind: "one", key: "distance", title: "How far are you willing to go?", hint: "Travel time from the centre.", options: DISTANCE_OPTIONS, placeholder: "e.g. anywhere with a direct train" },
  { kind: "multi", title: "What are they into?", hint: "Pick as many as you like.", placeholder: "e.g. street art, vintage shops" },
  { kind: "one", key: "energy", title: "What's the energy level?", hint: "Be honest about jet lag.", options: ENERGY_OPTIONS, placeholder: "e.g. slow morning, big night out" },
  { kind: "text", title: "Anything else?", hint: "Optional. Allergies, weather, a birthday, someone who hates walking..." },
];

function customKey(q: Question): CustomKey | null {
  if (q.kind === "one") return q.key;
  if (q.kind === "multi") return "vibes";
  return null;
}

function answered(q: Question, a: QuizAnswers): boolean {
  const key = customKey(q);
  const hasCustom = key ? Boolean(a.custom[key]?.trim()) : false;
  if (q.kind === "one") return a[q.key] !== null || hasCustom;
  if (q.kind === "multi") return a.vibes.length > 0 || hasCustom;
  return true;
}

function OptionButton({ option, selected, onClick }: { option: Option<string>; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-2xl border-[1.5px] p-4 text-left text-[15px] transition ${selected ? "border-red bg-red-soft" : "border-line bg-paper hover:border-[#D4B8B2]"}`}
    >
      <Icon name={option.icon} size={26} className="mb-2 text-red" />
      {option.label}
      {option.hint && <small className="mt-0.5 block text-[13px] text-muted">{option.hint}</small>}
    </button>
  );
}

function CustomField({ value, placeholder, onChange, onSubmit }: { value: string; placeholder: string; onChange: (v: string) => void; onSubmit: () => void }) {
  return (
    <div className="mt-4">
      <label htmlFor="quiz-custom" className="mb-1.5 block text-sm font-medium text-muted">
        Or in your own words
      </label>
      <input
        id="quiz-custom"
        value={value}
        maxLength={120}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-2xl border-[1.5px] border-line bg-paper px-4 py-3.5 text-[15px] focus:border-red focus:outline-none"
      />
    </div>
  );
}

/** Reusable question for "when", used by the click-through flow. */
export const WHEN_QUESTION: Question = {
  kind: "one",
  key: "when",
  title: "When is it happening?",
  hint: "So opening hours fit.",
  options: WHEN_OPTIONS,
  placeholder: "e.g. Saturday afternoon",
};


interface QuizProps {
  questions?: Question[];
  /** Analytics source, e.g. "quiz" or "flow". */
  source?: string;
  finishLabel?: string;
}

export function Quiz({ questions = DEFAULT_QUESTIONS, source = "quiz", finishLabel = "Show my plan" }: QuizProps) {
  const QUESTIONS = questions;
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>(EMPTY_ANSWERS);
  const q = QUESTIONS[step];
  const isLast = step === QUESTIONS.length - 1;
  const key = customKey(q);
  const customText = key ? (answers.custom[key] ?? "") : "";

  const finish = (final: QuizAnswers) => {
    track("search_started", { source });
    router.push(startPlan(answersToRequest(final), "Zurich", answersToContext(final), browserStorage()));
  };
  const next = (current: QuizAnswers = answers) => {
    if (!answered(q, current)) return;
    if (isLast) finish(current);
    else setStep((s) => s + 1);
  };
  /** Picking a tile on a single-choice question moves on by itself. */
  const pickOne = (k: SingleKey, value: string) => {
    setAnswers((a) => ({ ...a, [k]: value, custom: { ...a.custom, [k]: "" } }));
    setTimeout(() => setStep((s) => (s === step && !isLast ? s + 1 : s)), AUTO_ADVANCE_MS);
  };
  const setCustom = (text: string) => {
    if (!key) return;
    // Own words replace a tile on single-choice questions; on multi-choice they add to the picks.
    setAnswers((a) => ({ ...a, ...(q.kind === "one" && text.trim() ? { [q.key]: null } : {}), custom: { ...a.custom, [key]: text } }));
  };

  // Single-choice questions advance on tap; Next only appears once the user types their own answer.
  const showNext = q.kind !== "one" || customText.trim().length > 0;

  return (
    <main className="mx-auto max-w-[880px] px-5">
      <div className="mb-9 mt-6 h-1 overflow-hidden rounded bg-line" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={QUESTIONS.length}>
        <i className="block h-full bg-red transition-all" style={{ width: `${(step / QUESTIONS.length) * 100}%` }} />
      </div>

      <h1 className="font-serif text-[clamp(30px,5vw,44px)] font-semibold leading-tight text-red">{q.title}</h1>
      <p className="mb-6 mt-1.5 text-muted">{q.hint}</p>

      {q.kind === "one" && (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5">
            {q.options.map((o) => (
              <OptionButton key={o.value} option={o} selected={answers[q.key] === o.value} onClick={() => pickOne(q.key, o.value)} />
            ))}
          </div>
          <CustomField value={customText} placeholder={q.placeholder} onChange={setCustom} onSubmit={() => next()} />
        </>
      )}
      {q.kind === "multi" && (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5">
            {VIBE_OPTIONS.map((o) => {
              const selected = answers.vibes.includes(o.value);
              return (
                <OptionButton
                  key={o.value}
                  option={o}
                  selected={selected}
                  onClick={() => setAnswers((a) => ({ ...a, vibes: selected ? a.vibes.filter((v) => v !== o.value) : [...a.vibes, o.value] }))}
                />
              );
            })}
          </div>
          <CustomField value={customText} placeholder={q.placeholder} onChange={setCustom} onSubmit={() => next()} />
        </>
      )}
      {q.kind === "size" && (
        <div className="flex items-center gap-5">
          <button type="button" aria-label="Fewer people" onClick={() => setAnswers((a) => ({ ...a, size: Math.max(MIN_SIZE, a.size - 1) }))} className="grid size-12 place-items-center rounded-full border-[1.5px] border-red text-red">
            <Minus size={22} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <output className="min-w-[60px] text-center font-serif text-5xl text-red" aria-live="polite">
            {answers.size}
          </output>
          <button type="button" aria-label="More people" onClick={() => setAnswers((a) => ({ ...a, size: Math.min(MAX_SIZE, a.size + 1) }))} className="grid size-12 place-items-center rounded-full border-[1.5px] border-red text-red">
            <Plus size={22} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}
      {q.kind === "text" && (
        <textarea
          value={answers.extra}
          maxLength={300}
          onChange={(e) => setAnswers((a) => ({ ...a, extra: e.target.value }))}
          placeholder="e.g. My mum can't walk far, it'll probably rain, my friend is vegan."
          aria-label="Anything else"
          className="min-h-[110px] w-full rounded-2xl border-[1.5px] border-line bg-paper p-3.5 focus:border-red focus:outline-none"
        />
      )}

      <div className="mb-16 mt-9 flex min-h-[52px] items-center justify-between">
        <button type="button" onClick={() => setStep((s) => s - 1)} className={`inline-flex items-center gap-1.5 text-muted ${step === 0 ? "invisible" : ""}`}>
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" /> Back
        </button>
        {showNext && (
          <button
            type="button"
            onClick={() => next()}
            disabled={!answered(q, answers)}
            className="inline-flex items-center gap-2 rounded-full bg-red px-7 py-3.5 font-semibold text-white hover:bg-red-dark disabled:opacity-40"
          >
            {isLast ? finishLabel : "Next"} <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
      </div>
    </main>
  );
}
