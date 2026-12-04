"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import type { PlanContext } from "@/lib/plan/types";
import { browserStorage, EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import { DEFAULT_CITY, type CityId } from "@/lib/plan/cities";
import { extractContext, mergeExtracted } from "@/lib/plan/extract";
import { SearchFields } from "./SearchFields";
import { UnderstoodLine } from "./UnderstoodLine";

const MIN_REQUEST_LENGTH = 3;

/** The search card: pick the basics first, then say what you have in mind. */
export function SearchBox() {
  const router = useRouter();
  const [request, setRequest] = useState("");
  const [city, setCity] = useState<CityId>(DEFAULT_CITY);
  const [context, setContext] = useState<PlanContext>(EMPTY_CONTEXT);

  const typed = useMemo(() => extractContext(request, new Date()), [request]);

  useEffect(() => {
    track("landing_view");
  }, []);

  const go = () => {
    const clean = request.trim();
    if (clean.length < MIN_REQUEST_LENGTH) return;
    track("search_started", { source: "landing", location: city });
    router.push(startPlan(clean, city, mergeExtracted(context, typed), browserStorage()));
  };

  return (
    <form
      className="mx-auto max-w-[760px] rounded-[28px] border border-line bg-paper p-2 text-left shadow-[var(--shadow-card)]"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <SearchFields city={city} context={context} onCity={setCity} onContext={setContext} />

      <div className="px-3.5 pb-2 pt-4">
        <label htmlFor="request" className="block text-xs font-medium text-muted">
          What do you want to do?
        </label>
        <textarea
          id="request"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              go();
            }
          }}
          maxLength={500}
          rows={2}
          placeholder="Drinks after work, then somewhere to dance"
          className="mt-1 w-full resize-none bg-transparent text-base text-ink outline-none placeholder:text-muted/60"
        />
        <UnderstoodLine extracted={typed} />
      </div>

      <div className="flex items-center justify-between gap-3 px-3.5 pb-2">
        <p className="text-xs text-muted">Real places, free and instant</p>
        <button
          type="submit"
          disabled={request.trim().length < MIN_REQUEST_LENGTH}
          className="press inline-flex flex-none items-center gap-2 whitespace-nowrap rounded-full bg-red px-6 py-3 text-sm font-semibold text-paper transition-colors hover:bg-red-dark disabled:opacity-40"
        >
          Plan it <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
