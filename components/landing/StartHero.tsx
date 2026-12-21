"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { track } from "@/lib/analytics";
import { DEFAULT_CITY } from "@/lib/plan/cities";
import { extractContext, mergeExtracted } from "@/lib/plan/extract";
import { browserStorage, EMPTY_CONTEXT, loadCity, saveCity, startPlan, takeDraft } from "@/lib/plan/url";
import { FlowQuiz } from "@/components/quiz/FlowQuiz";
import { CityPicker } from "./CityPicker";
import { UnderstoodLine } from "./UnderstoodLine";

const MIN_REQUEST_LENGTH = 3;
const MAX_REQUEST_LENGTH = 500;

/**
 * The whole start page: a headline and one bar to describe the night, in a city.
 * The guided questions open in the same place, over the same photo.
 */
export function StartHero() {
  const router = useRouter();
  const [city, setCity] = useState<string>(DEFAULT_CITY);
  const [request, setRequest] = useState("");
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const canSubmit = request.trim().length >= MIN_REQUEST_LENGTH;
  // Day, group size and amount read from the text, sent along as settings.
  const typed = useMemo(() => extractContext(request, new Date()), [request]);

  useEffect(() => {
    track("landing_view");
    // The city chosen earlier in this tab; read after mount so the server and first render agree.
    const saved = takeDraft(browserStorage());
    if (!saved) {
      setCity((current) => (current === DEFAULT_CITY ? loadCity(browserStorage()) : current));
      return;
    }
    setCity(saved.location);
    saveCity(browserStorage(), saved.location);
    setRequest(saved.text);
  }, []);

  const chooseCity = (location: string) => {
    setCity(location);
    saveCity(browserStorage(), location);
  };

  const go = () => {
    if (!canSubmit) return;
    track("search_started", { source: "landing", location: city });
    router.push(startPlan(request.trim(), city, mergeExtracted(EMPTY_CONTEXT, typed), browserStorage(), true));
  };

  const openQuiz = () => {
    // The city stays the one shown in the bar; the questions read it when they finish.
    saveCity(browserStorage(), city);
    flushSync(() => setIsQuizOpen(true));
    track("quiz_opened");
    window.scrollTo({ top: 0 });
  };

  if (isQuizOpen) {
    return (
      <div className="animate-rise px-0 pt-6 sm:pt-10">
        <FlowQuiz onExit={() => setIsQuizOpen(false)} />
      </div>
    );
  }

  return (
    // Headline and bar sit together in the sky, so the bar is the first thing the eye reaches; the skyline stays free below.
    <div className="flex flex-1 flex-col items-center gap-9 sm:gap-11">
      <div className="flex flex-col items-center">
        <h1 className="animate-rise t-display max-w-[900px]">Plan your night out.</h1>
        <p className="animate-rise mt-5 max-w-[520px] text-base text-white/85 text-pretty sm:text-lg" style={{ "--delay": "80ms" } as CSSProperties}>
          Or a Saturday, or the whole weekend. Say what you feel like, and the agent plans it from real places.
        </p>
      </div>

      <div className="flex w-full flex-col items-center">
        <form
          className="animate-rise flex h-16 w-full max-w-[680px] items-center gap-1 rounded-full border border-white/30 bg-white/10 p-2 shadow-[0_8px_40px_rgba(11,19,38,0.35)] backdrop-blur-md transition-colors focus-within:border-white/60 focus-within:bg-white/15"
          style={{ "--delay": "160ms" } as CSSProperties}
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <CityPicker value={city} onChange={chooseCity} variant="chip" />
          <span aria-hidden="true" className="h-6 w-px flex-none bg-white/25" />
          <label htmlFor="request" className="sr-only">
            Describe your night out
          </label>
          <input
            id="request"
            type="text"
            // Some browser extensions add attributes to text fields before React loads; that is not a real mismatch.
            suppressHydrationWarning
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            maxLength={MAX_REQUEST_LENGTH}
            enterKeyHint="go"
            autoComplete="off"
            placeholder="Describe your night"
            className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base sm:px-3 text-white outline-none placeholder:text-white/70"
          />
          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Plan it"
            className="press grid size-12 flex-none place-items-center rounded-full bg-white text-night transition-[background-color,opacity] hover:bg-white/90 disabled:opacity-60"
          >
            <ArrowUp size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>
        {/* What was read from the text (day, group size, amount), so the visitor sees it before planning. */}
        <UnderstoodLine extracted={typed} onPhoto className="mt-3" />

        <button
          type="button"
          onClick={openQuiz}
          className="animate-rise mt-5 inline-flex min-h-11 items-center text-base font-medium text-white underline decoration-white/50 underline-offset-4 transition-colors hover:decoration-white"
          style={{ "--delay": "240ms" } as CSSProperties}
        >
          Or answer a few questions
        </button>
      </div>
    </div>
  );
}
