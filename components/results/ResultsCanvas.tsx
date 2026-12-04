"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Map as MapIcon, X } from "lucide-react";
import { withoutContextRepeats } from "@/lib/plan/needs";
import { newPlaceIds, type PlanViewState } from "@/lib/plan/state";
import type { PlanContext, PlanPlace } from "@/lib/plan/types";
import { bookableMainPicks } from "@/lib/booking/stops";
import { isBookable, wishFor } from "@/lib/booking/wish";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { NeedsChips } from "@/components/thinking/NeedsChips";
import { ContextBar } from "@/components/plan/ContextBar";
import { ShareButton } from "@/components/share/ShareButton";
import { ChatPanel, type SendFn } from "./ChatPanel";
import { BookList } from "./BookList";
import { CostLine } from "./CostLine";
import { DiveDeeper } from "./DiveDeeper";
import { AltCard, PlaceCard } from "./PlaceCard";
import { MapLegend, mapsConfigured, PlaceMap } from "./PlaceMap";
import { PAGE_CONTAINER } from "@/components/SiteHeader";
import { ReserveProvider } from "./Reserve";
import type { ReserveTarget } from "./ReserveControls";
import { Timeline } from "./Timeline";
import { WeatherLine } from "./WeatherLine";

/** Tailwind's xl breakpoint, where the chat moves into a sidebar. */
const WIDE_QUERY = "(min-width: 1280px)";
/** Tailwind's lg breakpoint, from where the map is always visible. */
const MAP_VISIBLE_QUERY = "(min-width: 1024px)";

interface ResultsCanvasProps {
  state: PlanViewState;
  request: string;
  context: PlanContext;
  pinned: ReadonlySet<string>;
  onTogglePin: (id: string) => void;
  onSend: SendFn;
  onFeedback: (messageIndex: number, value: "yes" | "no") => void;
  onContextChange: (next: PlanContext) => void;
  onSelectSet: (index: number) => void;
}

function VersionPager({ index, total, onSelect }: { index: number; total: number; onSelect: (i: number) => void }) {
  if (total < 2) return null;
  return (
    <nav className="inline-flex items-center gap-1 text-sm text-muted" aria-label="Plan versions">
      <button type="button" onClick={() => onSelect(index - 1)} disabled={index === 0} aria-label="Earlier version" className="rounded-full p-1 hover:text-red disabled:opacity-30">
        <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <span aria-live="polite">
        Version {index + 1} of {total}
      </span>
      <button type="button" onClick={() => onSelect(index + 1)} disabled={index === total - 1} aria-label="Later version" className="rounded-full p-1 hover:text-red disabled:opacity-30">
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </nav>
  );
}

function cityOf(location: string): string {
  return location.split(",")[0]?.trim() || location;
}

export function ResultsCanvas({ state, request, context, pinned, onTogglePin, onSend, onFeedback, onContextChange, onSelectSet }: ResultsCanvasProps) {
  const plan = state.sets[state.index];
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const isWide = useMediaQuery(WIDE_QUERY);
  const mapVisible = useMediaQuery(MAP_VISIBLE_QUERY);
  const [activeLegTo, setActiveLegTo] = useState<string | null>(null);
  const isNew = useMemo(() => newPlaceIds(state), [state]);

  const places = useMemo<PlanPlace[]>(() => (plan ? plan.sections.flatMap((s) => s.places) : []), [plan]);
  const legTo = useMemo(() => new Map((plan?.legs ?? []).map((l) => [l.toPlaceId, l])), [plan]);

  if (!plan) return null;
  const targetFor = (place: PlanPlace): ReserveTarget => ({ place, context: { searchId: plan.searchId, wish: wishFor(place, plan.dayName, context.size, new Date()) } });
  const reserveFor = (placeId: string) => {
    const place = places.find((p) => p.id === placeId);
    return place && isBookable(place) ? targetFor(place) : null;
  };
  const hasMap = mapsConfigured();
  const busy = state.refining;
  const focusCard = (id: string) => {
    setActiveId(id);
    setMapOpen(false);
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  /** Same leg from the timeline or the map: toggle focus; on phones open the map at that leg. */
  const selectLeg = (toPlaceId: string) => {
    const next = activeLegTo === toPlaceId ? null : toPlaceId;
    setActiveLegTo(next);
    if (next && !mapVisible) setMapOpen(true);
    if (next && mapVisible) document.getElementById(`leg-${next}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const map = <PlaceMap places={places} legs={plan.legs} activeId={activeId} onSelect={focusCard} activeLegTo={activeLegTo} onSelectLeg={selectLeg} />;

  return (
    <ReserveProvider>
      <div className={`${PAGE_CONTAINER} gap-6 pt-6 lg:grid lg:grid-cols-2 lg:items-start xl:grid-cols-[320px_minmax(0,1fr)_minmax(0,0.9fr)]`}>
        {isWide && <ChatPanel variant="sidebar" messages={state.chat} steps={state.steps} busy={busy} onSend={onSend} onFeedback={onFeedback} plan={plan} />}

        <main className={`min-w-0 pb-[calc(var(--chat-bar-h)+1.5rem)] xl:pb-10 ${busy ? "opacity-60 transition-opacity" : ""}`} aria-busy={busy}>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-red">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {plan.dayName} · {cityOf(plan.location)}
                </span>
                {plan.weather && <WeatherLine weather={plan.weather} />}
              </span>
              <span className="flex items-center gap-2"><VersionPager index={state.index} total={state.sets.length} onSelect={onSelectSet} /><ShareButton searchId={plan.searchId} title={plan.title} /></span>
            </div>
            <h1 className="mt-2 t-title">{plan.title}</h1>
            <p className="mt-3 line-clamp-2 max-w-[680px] text-base text-muted">You asked: &ldquo;{request}&rdquo;</p>
            <NeedsChips needs={withoutContextRepeats(plan.needs, context, { dayName: plan.dayName })} className="mt-4" />
            <div className="mt-4">
              <ContextBar context={context} dayName={plan.dayName} disabled={busy} applyLabel="Update plan" emptyLabel="Add who, when and budget" onApply={onContextChange} />
            </div>
            <CostLine plan={plan} context={context} />
          </div>

          <Timeline stops={plan.timeline} legs={plan.legs} dayName={plan.dayName} activeLegTo={activeLegTo} onSelectLeg={selectLeg} reserveFor={reserveFor} />

          {plan.sections.map((section, si) => {
            const [main, ...alternatives] = section.places;
            return (
              <section key={`${section.heading}-${si}`} className="mt-10" aria-labelledby={`section-${si}`}>
                <h2 id={`section-${si}`} className="t-heading">
                  {section.heading}
                </h2>
                {section.subtitle && <p className="mt-0.5 text-sm text-muted">{section.subtitle}</p>}
                <div className="mt-4">
                  <PlaceCard
                    key={main.id}
                    place={main}
                    dayName={plan.dayName}
                    leg={legTo.get(main.id)}
                    pinned={pinned.has(main.id)}
                    isNew={isNew.has(main.id)}
                    onTogglePin={onTogglePin}
                    onFocus={setActiveId}
                    reserve={{ searchId: plan.searchId, wish: wishFor(main, plan.dayName, context.size, new Date()) }}
                    priority={si === 0}
                  />
                </div>
                {alternatives.length > 0 && (
                  <div className="mt-3 pl-3 sm:pl-6">
                    <p className="mb-2 text-sm font-medium text-muted">Or try</p>
                    <div className="grid gap-2">
                      {alternatives.map((alt) => (
                        <AltCard key={alt.id} place={alt} main={main} isNew={isNew.has(alt.id)} busy={busy} onFocus={setActiveId} onAction={onSend} />
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}

          <BookList targets={bookableMainPicks(plan.sections).map(targetFor)} />

          <p className="mt-8 text-xs text-muted">Places, ratings, photos, opening hours and routes from Google Maps.</p>
          <DiveDeeper plan={plan} request={request} />
        </main>

        {hasMap && (
          <section className="sticky top-20 hidden overflow-hidden rounded-card border border-line bg-paper lg:block" aria-labelledby="map-heading">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
              <div>
                <h2 id="map-heading" className="t-heading">
                  Map and route
                </h2>
                <p className="text-xs text-muted">
                  {plan.legs.length > 0 ? "Tap a line or a step to see that part of the way." : "Numbers match the cards."}
                </p>
              </div>
              <MapLegend inline />
            </div>
            <div className="h-[min(62vh,620px)]">{map}</div>
          </section>
        )}
      </div>

      {hasMap && !mapOpen && (
        <button
          type="button"
          onClick={() => setMapOpen(true)}
          className="fixed bottom-[calc(var(--chat-bar-h)+12px)] right-4 z-20 inline-flex items-center gap-2 rounded-control bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-lg lg:hidden"
        >
          <MapIcon size={16} strokeWidth={1.5} aria-hidden="true" /> Map and route
        </button>
      )}
      {mapOpen && (
        <div className="fixed inset-0 z-50 bg-cream lg:hidden" role="dialog" aria-modal="true" aria-label="Map of your plan">
          <button
            type="button"
            onClick={() => setMapOpen(false)}
            aria-label="Close map"
            className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-white text-ink shadow-md"
          >
            <X size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {map}
          <MapLegend />
        </div>
      )}

      {!isWide && <ChatPanel variant="sheet" messages={state.chat} steps={state.steps} busy={busy} onSend={onSend} onFeedback={onFeedback} plan={plan} />}
    </ReserveProvider>
  );
}
