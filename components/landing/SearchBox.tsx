"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import type { PlanContext } from "@/lib/plan/types";
import { browserStorage, EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import { ContextBar } from "@/components/plan/ContextBar";
import { DEFAULT_CITY, type CityId } from "@/lib/plan/cities";
import { CityPicker } from "./CityPicker";

const MIN_REQUEST_LENGTH = 3;

export function SearchBox() {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [location, setLocation] = useState<CityId>(DEFAULT_CITY);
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
        className="mx-auto max-w-[640px] rounded-[26px] border border-gold-soft/60 bg-paper p-3.5 text-left text-ink shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_24px_50px_-20px_rgba(20,0,4,0.55)] transition-shadow duration-300 focus-within:shadow-[0_0_0_4px_rgba(200,162,107,0.35),0_24px_50px_-20px_rgba(20,0,4,0.55)]"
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
          <CityPicker value={location} onChange={setLocation} />
          <button
            type="submit"
            disabled={request.trim().length < MIN_REQUEST_LENGTH}
            className="press inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-red to-red-dark px-6 py-3 font-semibold text-paper shadow-[0_1px_0_rgba(255,255,255,0.25)_inset,0_8px_18px_-8px_rgba(92,16,24,0.7)] hover:brightness-110 disabled:opacity-40"
          >
            Plan it <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </form>

      <div className="mt-5 flex justify-center">
        <ContextBar context={context} applyLabel="Done" emptyLabel="Who, how many, when, budget" compact onApply={setContext} />
      </div>
    </>
  );
}
