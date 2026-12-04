"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Collapse } from "@/components/ui/Collapse";
import { track } from "@/lib/analytics";
import { DEFAULT_CITY, type CityId } from "@/lib/plan/cities";
import { isExampleText, type OccasionExample } from "@/lib/plan/examples";
import { mergeInferred, readContext, type ContextKey } from "@/lib/plan/infer";
import { spokenSummary } from "@/lib/plan/summary";
import type { PlanContext } from "@/lib/plan/types";
import { browserStorage, EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import { DetailChips } from "./DetailChips";
import { ExampleChips } from "./ExampleChips";
import { UnderstoodLine } from "./UnderstoodLine";
import { CAPTION, CHIP_TEXT, LABEL } from "./styles";

const MIN_REQUEST_LENGTH = 3;
const MAX_REQUEST_LENGTH = 500;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** The start card: say the occasion, check the details we read from it, plan. */
export function OccasionCard() {
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const examplesRef = useRef<HTMLDivElement>(null);
  const bringIntoView = useRef(false);
  const pendingFocus = useRef<"plan" | "examples" | null>(null);
  const [text, setText] = useState("");
  const [city, setCity] = useState<CityId>(DEFAULT_CITY);
  const [manual, setManual] = useState<PlanContext>(EMPTY_CONTEXT);
  const [touched, setTouched] = useState<ReadonlySet<ContextKey>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(true);

  useEffect(() => {
    track("landing_view");
  }, []);

  const ready = text.trim().length >= MIN_REQUEST_LENGTH;
  if (ready && !revealed) setRevealed(true);

  const read = useMemo(() => readContext(text, new Date()), [text]);
  const context = useMemo(() => mergeInferred(manual, read, touched), [manual, read, touched]);

  const changeText = (value: string) => {
    setText(value);
    const long = value.trim().length >= MIN_REQUEST_LENGTH;
    // Typing folds the examples away; emptying the box brings them back.
    setExamplesOpen(!long);
  };

  const pick = <K extends keyof PlanContext>(key: K, value: PlanContext[K]) => {
    // A budget picked by hand replaces an amount read from the text.
    const keys: ContextKey[] = key === "budget" ? [key, "budgetChf"] : [key];
    setManual((current) => ({ ...current, [key]: value, ...(key === "budget" ? { budgetChf: null } : {}) }));
    setTouched((current) => new Set([...current, ...keys]));
  };

  const useExample = (example: OccasionExample) => {
    setText(example.sentence);
    setExamplesOpen(false);
    bringIntoView.current = true;
    // On touch screens, focusing the textarea would open the keyboard over the details and the button.
    if (window.matchMedia("(pointer: coarse)").matches) pendingFocus.current = "plan";
    else inputRef.current?.focus();
  };

  const reopenExamples = () => {
    pendingFocus.current = "examples";
    setExamplesOpen(true);
  };

  // The pressed button disappears, so hand focus to the next sensible control instead of the page.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const element = target === "plan" ? submitRef.current : examplesRef.current?.querySelector("button");
    if (!element || (element instanceof HTMLButtonElement && element.disabled)) return;
    pendingFocus.current = null;
    element.focus({ preventScroll: true });
  }, [text, examplesOpen]);

  // Once the examples have folded away, make sure the details and Plan it are on screen.
  const onLayoutSettled = useCallback(() => {
    if (!bringIntoView.current) return;
    bringIntoView.current = false;
    const behavior = window.matchMedia(REDUCED_MOTION).matches ? "auto" : "smooth";
    submitRef.current?.scrollIntoView({ block: "nearest", behavior });
  }, []);

  const go = () => {
    const request = text.trim();
    if (request.length < MIN_REQUEST_LENGTH) return;
    track("search_started", { source: "landing", location: city, example: isExampleText(request) });
    router.push(startPlan(request, city, context, browserStorage(), true));
  };

  return (
    <form
      className="mx-auto max-w-[760px] rounded-xl border border-line bg-paper p-5 text-left shadow-[var(--shadow-card)] transition-colors focus-within:border-red/40 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <label htmlFor="occasion" className="t-heading block">
        What&apos;s the occasion?
      </label>
      <textarea
        id="occasion"
        ref={inputRef}
        value={text}
        onChange={(e) => changeText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            go();
          }
        }}
        enterKeyHint="go"
        maxLength={MAX_REQUEST_LENGTH}
        rows={2}
        placeholder="My parents are visiting this weekend"
        className="mt-3 w-full resize-none border-b border-line bg-transparent pb-3 text-lg text-ink outline-none transition-colors focus-visible:outline-none placeholder:text-muted/60 focus:border-red/40"
      />
      <UnderstoodLine extracted={read} className="mt-2" />

      <Collapse open={examplesOpen} onSettled={onLayoutSettled}>
        <div ref={examplesRef} className="pt-5">
          <ExampleChips onPick={useExample} />
        </div>
      </Collapse>
      <Collapse open={revealed} overflowWhenOpen onSettled={onLayoutSettled}>
        <div className="pt-5">
          <p className={`mb-2 ${LABEL}`}>From what you wrote, we&apos;ll plan for</p>
          <DetailChips city={city} context={context} onCity={setCity} onPick={pick} />
        </div>
      </Collapse>
      <p className="sr-only" aria-live="polite">
        {revealed ? spokenSummary(context) : ""}
      </p>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-3">
        {ready && !examplesOpen && isExampleText(text) ? (
          <button type="button" onClick={reopenExamples} className={`min-h-11 ${CHIP_TEXT} text-muted underline-offset-4 transition-colors hover:text-red hover:underline`}>
            Other examples
          </button>
        ) : (
          <p className={CAPTION}>Real places, free and instant</p>
        )}
        <button
          ref={submitRef}
          type="submit"
          disabled={!ready}
          className="press inline-flex min-h-11 flex-none items-center gap-2 whitespace-nowrap rounded-md bg-red px-6 text-sm font-semibold text-paper transition-colors hover:bg-red-dark disabled:opacity-40"
        >
          Plan it <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
