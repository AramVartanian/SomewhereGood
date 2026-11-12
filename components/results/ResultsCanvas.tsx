"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Map as MapIcon, Sparkles, X } from "lucide-react";
import type { PlanViewState } from "@/lib/plan/state";
import { useMediaQuery } from "@/lib/useMediaQuery";
import type { PlanContext, PlanPlace } from "@/lib/plan/types";
import { NeedsChips } from "@/components/thinking/NeedsChips";
import { ChatPanel } from "./ChatPanel";
import { DiveDeeper } from "./DiveDeeper";
import { FilterBar } from "./FilterBar";
import { PlaceCard } from "./PlaceCard";
import { mapsConfigured, PlaceMap } from "./PlaceMap";
import { Timeline } from "./Timeline";

/** Matches Tailwind's xl breakpoint, where the chat moves into a sidebar. */
const WIDE_QUERY = "(min-width: 1280px)";

interface ResultsCanvasProps {
  state: PlanViewState;
  request: string;
  context: PlanContext;
  pinned: ReadonlySet<string>;
  onTogglePin: (id: string) => void;
  onRefine: (text: string) => void;
  onContextChange: (next: PlanContext, changedLabel: string) => void;
  onSelectSet: (index: number) => void;
}

function SetPager({ index, total, onSelect }: { index: number; total: number; onSelect: (i: number) => void }) {
  if (total < 2) return null;
  return (
    <nav className="inline-flex items-center gap-1 text-sm text-muted" aria-label="Result sets">
      <button type="button" onClick={() => onSelect(index - 1)} disabled={index === 0} aria-label="Previous result set" className="rounded-full p-1 hover:text-red disabled:opacity-30">
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <span aria-live="polite">
        {index + 1} / {total}
      </span>
      <button type="button" onClick={() => onSelect(index + 1)} disabled={index === total - 1} aria-label="Next result set" className="rounded-full p-1 hover:text-red disabled:opacity-30">
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </nav>
  );
}

export function ResultsCanvas({ state, request, context, pinned, onTogglePin, onRefine, onContextChange, onSelectSet }: ResultsCanvasProps) {
  const plan = state.sets[state.index];
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const isWide = useMediaQuery(WIDE_QUERY);

  const places = useMemo<PlanPlace[]>(
    () => (plan ? plan.sections.flatMap((s) => s.places).sort((a, b) => a.number - b.number) : []),
    [plan],
  );

  if (!plan) return null;
  const focusCard = (id: string) => {
    setActiveId(id);
    setMapOpen(false);
    document.getElementById(`place-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const hasMap = mapsConfigured();

  return (
    <>
      <div className="mx-auto max-w-[1440px] gap-6 px-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[320px_minmax(0,1fr)_400px]">
        {isWide && <ChatPanel variant="sidebar" messages={state.chat} steps={state.steps} busy={state.refining} onSend={onRefine} />}

        <main className={`min-w-0 pb-32 xl:pb-10 ${state.refining ? "opacity-60 transition-opacity" : ""}`} aria-busy={state.refining}>
          <div className="pt-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-red">
                <Sparkles size={14} strokeWidth={1.5} aria-hidden="true" /> AI suggestion
              </span>
              <SetPager index={state.index} total={state.sets.length} onSelect={onSelectSet} />
            </div>
            <h1 className="mt-2 font-serif text-[clamp(34px,6vw,54px)] font-semibold leading-[1.05] text-red">{plan.title}</h1>
            <p className="mt-3 line-clamp-2 max-w-[680px] italic text-muted">You asked: &ldquo;{plan.request || request}&rdquo;</p>
            <NeedsChips needs={plan.needs} className="mt-4" />
            <FilterBar context={context} disabled={state.refining} onChange={onContextChange} />
          </div>

          <Timeline stops={plan.timeline} />

          {plan.sections.map((section, si) => (
            <section key={`${section.heading}-${si}`} className="mt-9" aria-labelledby={`section-${si}`}>
              <h2 id={`section-${si}`} className="font-serif text-2xl text-red">
                {section.heading}
              </h2>
              {section.subtitle && <p className="mt-0.5 text-sm text-muted">{section.subtitle}</p>}
              <div className="mt-4 grid gap-3.5">
                {section.places.map((p) => (
                  <PlaceCard key={p.id} place={p} pinned={pinned.has(p.id)} onTogglePin={onTogglePin} onFocus={setActiveId} priority={p.number === 1} />
                ))}
              </div>
            </section>
          ))}

          <p className="mt-6 text-xs text-muted">Places, ratings, photos and opening hours from Google Maps.</p>
          <DiveDeeper plan={plan} request={request} />
        </main>

        {hasMap && (
          <div className="sticky top-4 hidden h-[calc(100dvh-2rem)] overflow-hidden rounded-[20px] border border-line lg:block">
            <PlaceMap places={places} activeId={activeId} onSelect={focusCard} />
          </div>
        )}
      </div>

      {hasMap && (
        <button
          type="button"
          onClick={() => setMapOpen(true)}
          className="fixed bottom-24 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-lg lg:hidden"
        >
          <MapIcon size={16} strokeWidth={1.5} aria-hidden="true" /> Map
        </button>
      )}
      {mapOpen && (
        <div className="fixed inset-0 z-40 bg-cream lg:hidden" role="dialog" aria-modal="true" aria-label="Map of your plan">
          <button
            type="button"
            onClick={() => setMapOpen(false)}
            aria-label="Close map"
            className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-white text-ink shadow-md"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <PlaceMap places={places} activeId={activeId} onSelect={focusCard} />
        </div>
      )}

      {!isWide && <ChatPanel variant="bar" messages={state.chat} steps={state.steps} busy={state.refining} onSend={onRefine} />}
    </>
  );
}
