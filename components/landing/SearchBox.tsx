"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin } from "lucide-react";
import { track } from "@/lib/analytics";
import { EXAMPLE_PROMPTS } from "@/lib/plan/options";
import type { PlanContext } from "@/lib/plan/types";
import { browserStorage, EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import { ContextBar } from "@/components/plan/ContextBar";

const MIN_REQUEST_LENGTH = 3;

export function SearchBox() {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [location, setLocation] = useState("Zurich");
  const [context, setContext] = useState<PlanContext>(EMPTY_CONTEXT);

  useEffect(() => {
    track("landing_view");
  }, []);

  const go = (text: string) => {
    const clean = text.trim();
    if (clean.length < MIN_REQUEST_LENGTH) return;
    track("search_started", { source: "landing", location });
    router.push(startPlan(clean, location, context, browserStorage()));
  };


  return (
    <>
      <form
        className="mx-auto max-w-[640px] rounded-3xl border border-line bg-white p-3.5 text-left shadow-[0_10px_30px_rgba(120,40,40,0.08)]"
        onSubmit={(e) => {
          e.preventDefault();
          go(request);
        }}
      >
        <label htmlFor="request" className="sr-only">
          What do you want to do?
        </label>
        <textarea
          id="request"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              go(request);
            }
          }}
          maxLength={500}
          rows={3}
          placeholder="e.g. Drinks with 3 friends tonight, under CHF 50 each, close to Langstrasse"
          className="w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-muted/80"
        />
        <div className="flex items-center justify-between gap-2.5">
          <label className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium text-red">
            <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">Where are you?</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={80}
              className="w-[110px] bg-transparent text-ink outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={request.trim().length < MIN_REQUEST_LENGTH}
            className="inline-flex items-center gap-2 rounded-full bg-red px-6 py-3 font-semibold text-white transition hover:bg-red-dark active:scale-[0.98] disabled:opacity-40"
          >
            Plan it <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </form>

      <div className="mt-4 flex justify-center">
        <ContextBar context={context} applyLabel="Done" emptyLabel="Who, how many, when, budget" compact onApply={setContext} />
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => go(prompt)}
            className="rounded-full border border-line bg-paper px-4 py-2 text-sm text-ink transition-colors hover:border-red hover:text-red"
          >
            {prompt}
          </button>
        ))}
      </div>
    </>
  );
}
