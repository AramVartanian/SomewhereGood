"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import { DEFAULT_CITY, type CityId } from "@/lib/plan/cities";
import { browserStorage, EMPTY_CONTEXT, startPlan } from "@/lib/plan/url";
import { CityPicker } from "./CityPicker";

const MIN_REQUEST_LENGTH = 3;
const MAX_REQUEST_LENGTH = 500;

/** A small text card for people who would rather write it down than tap through the questions. */
export function OwnWordsCard() {
  const router = useRouter();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [request, setRequest] = useState("");
  const [location, setLocation] = useState<CityId>(DEFAULT_CITY);
  const canSubmit = request.trim().length >= MIN_REQUEST_LENGTH;

  // The card opens on demand, so the cursor goes straight into it.
  useEffect(() => {
    textRef.current?.focus();
  }, []);

  const go = () => {
    if (!canSubmit) return;
    track("search_started", { source: "landing", location });
    router.push(startPlan(request.trim(), location, EMPTY_CONTEXT, browserStorage()));
  };

  return (
    <form
      id="own-words"
      className="animate-reveal mx-auto mt-5 max-w-[560px] rounded-3xl border border-line bg-paper p-3.5 text-left shadow-[var(--shadow-card)]"
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <label htmlFor="request" className="block px-2 pt-1 text-sm font-medium text-muted">
        What do you feel like doing?
      </label>
      <textarea
        id="request"
        ref={textRef}
        value={request}
        onChange={(e) => setRequest(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey) return;
          e.preventDefault();
          go();
        }}
        maxLength={MAX_REQUEST_LENGTH}
        rows={3}
        enterKeyHint="go"
        placeholder="e.g. Drinks with 3 friends tonight, under CHF 50 each, close to Langstrasse"
        className="w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-muted/80"
      />
      <div className="flex items-center justify-between gap-2.5">
        <CityPicker value={location} onChange={setLocation} />
        <button
          type="submit"
          disabled={!canSubmit}
          className="press inline-flex min-h-12 items-center gap-2 rounded-full bg-red px-6 text-base font-semibold text-white transition-colors hover:bg-red-dark disabled:opacity-40"
        >
          Plan it <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
