"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Map as MapIcon, WifiOff, X } from "lucide-react";
import { track } from "@/lib/analytics";
import { bookableMainPicks } from "@/lib/booking/stops";
import { isBookable, wishFor } from "@/lib/booking/wish";
import type { PlanChange } from "@/lib/plan/choices";
import { cityName } from "@/lib/plan/cityName";
import { withoutContextRepeats } from "@/lib/plan/needs";
import type { PlanBase } from "@/lib/plan/persist";
import { newPlaceIds } from "@/lib/plan/state";
import type { Plan, PlanContext, PlanPlace } from "@/lib/plan/types";
import { MAX_PLACES } from "@/lib/places/library";
import { deviceStorage } from "@/lib/localList";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { useOnline } from "@/lib/useOnline";
import { NeedsChips } from "@/components/thinking/NeedsChips";
import { Spinner } from "@/components/thinking/ThinkingScreen";
import { ContextBar } from "@/components/plan/ContextBar";
import { PAGE_CONTAINER } from "@/components/SiteHeader";
import type { ToastMessage } from "@/components/ui/Toast";
import { AgentLog } from "./AgentLog";
import { ChatPanel } from "./ChatPanel";
import { CostLine } from "./CostLine";
import { Alternatives, PlaceCard } from "./PlaceCard";
import { MapLegend, mapsConfigured, PlaceMap } from "./PlaceMap";
import { PlanActions, VersionMenu } from "./PlanActions";
import { ReserveProvider, type ReserveTarget } from "./Reserve";
import { Timeline } from "./Timeline";
import { useChangeDraft } from "./useChangeDraft";
import type { PlanPage } from "./usePlanPage";
import { WeatherLine } from "./WeatherLine";

/** Tailwind's xl breakpoint, where the chat moves into a sidebar. */
const WIDE_QUERY = "(min-width: 1280px)";
/** Tailwind's lg breakpoint, from where the map is always visible. */
const MAP_VISIBLE_QUERY = "(min-width: 1024px)";
const HEART_EXPLAINED_KEY = "sg:heart-explained";
const HEART_EXPLAINED = "Saved to Your places. The agent also keeps it when you change this plan.";
const HEART_SAVED = "Saved to Your places.";
const HEART_REMOVED = "Removed from Your places.";

const PLACES_FULL = `Your places holds ${MAX_PLACES}. Remove one there to save another.`;

interface ResultsCanvasProps {
  page: PlanPage;
  plan: Plan;
  base: PlanBase;
  toast: (message: ToastMessage) => void;
  onFeedback: (messageIndex: number, value: "yes" | "no") => void;
  onContextChange: (next: PlanContext) => void;
}

/** The first heart says what it does; later ones only fill. */
function isFirstHeart(): boolean {
  const storage = deviceStorage();
  try {
    if (!storage || storage.getItem(HEART_EXPLAINED_KEY)) return false;
    storage.setItem(HEART_EXPLAINED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="mb-4 flex items-center gap-2 rounded-control border border-line bg-paper px-3 py-2 text-sm text-ink">
      {children}
    </p>
  );
}

export function ResultsCanvas({ page, plan, base, toast, onFeedback, onContextChange }: ResultsCanvasProps) {
  const { state, context, hearted, prefs, changePrefs, toggleHeart } = page;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [activeLegTo, setActiveLegTo] = useState<string | null>(null);
  const [swapId, setSwapId] = useState<string | null>(null);
  const isWide = useMediaQuery(WIDE_QUERY);
  const mapVisible = useMediaQuery(MAP_VISIBLE_QUERY);
  const isOnline = useOnline();
  const isNew = useMemo(() => newPlaceIds(state), [state]);
  const draft = useChangeDraft(page.change);
  const busy = state.refining;

  const places = useMemo<PlanPlace[]>(() => plan.sections.flatMap((s) => s.places), [plan]);
  const targets = useMemo<ReserveTarget[]>(
    () => bookableMainPicks(plan.sections).map((place) => ({ place, wish: wishFor(place, plan.dayName, context.size, new Date(), plan.timeZone) })),
    [context.size, plan],
  );
  const targetOf = (placeId: string) => targets.find((t) => t.place.id === placeId && isBookable(t.place)) ?? null;

  useEffect(() => {
    if (!busy) setSwapId(null);
  }, [busy]);

  const onBookedChange = useCallback((booked: string[]) => void changePrefs({ booked }), [changePrefs]);
  const router = useRouter();
  const onHeart = (place: PlanPlace) => {
    const result = toggleHeart(place);
    if (result === "full") return toast({ text: PLACES_FULL, action: { label: "Open", onClick: () => router.push("/places") } });
    // Every tap says where the place went, so the heart never changes silently.
    if (result === "added") return toast({ text: isFirstHeart() ? HEART_EXPLAINED : HEART_SAVED, action: { label: "View", onClick: () => router.push("/places") } });
    toast({ text: HEART_REMOVED, action: { label: "Undo", onClick: () => toggleHeart(place) } });
  };
  const onUse = (place: PlanPlace, change: PlanChange) => {
    setSwapId(place.id);
    page.change(change);
  };
  const openCard = (id: string) => {
    setMapOpen(false);
    setActiveId(id);
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
  };
  /** Same leg from the timeline or the map: toggle focus; on phones open the map at that leg. */
  const selectLeg = (toPlaceId: string) => {
    const next = activeLegTo === toPlaceId ? null : toPlaceId;
    setActiveLegTo(next);
    if (next && !mapVisible) setMapOpen(true);
    if (next && mapVisible) document.getElementById(`leg-${next}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const hasMap = mapsConfigured() && !plan.unopened;
  const map = <PlaceMap places={places} legs={plan.legs} activeId={activeId} onSelect={openCard} onPoint={setActiveId} activeLegTo={activeLegTo} onSelectLeg={selectLeg} />;
  const chat = (
    <ChatPanel
      variant={isWide ? "sidebar" : "sheet"}
      messages={state.chat}
      steps={state.steps}
      busy={busy}
      isOnline={isOnline && !plan.unopened}
      draft={draft}
      onStop={page.stop}
      onFeedback={onFeedback}
      plan={plan}
    />
  );

  return (
    <ReserveProvider planId={page.planId} searchId={plan.searchId} targets={targets} booked={prefs.booked} onBookedChange={onBookedChange}>
      {/* A solid band under the header: the plan scrolls beneath it, so nothing shows half cut above the chat and the map. */}
      <div aria-hidden="true" className="sticky top-16 z-20 -mb-4 hidden h-4 bg-cream lg:block" />
      <div className={`${PAGE_CONTAINER} gap-6 pt-6 lg:grid lg:grid-cols-2 lg:items-start xl:grid-cols-[320px_minmax(0,1fr)_minmax(0,0.9fr)]`}>
        {isWide && chat}

        <main className="min-w-0 pb-[calc(var(--chat-bar-h)+1.5rem)] xl:pb-10" aria-busy={busy}>
          {!isOnline && (
            <Notice>
              <WifiOff size={15} strokeWidth={1.5} className="flex-none text-red" aria-hidden="true" /> You are offline. The plan stays here to read; changes work again once you
              are back.
            </Notice>
          )}
          {isOnline && page.isOnServer === false && <Notice>This plan is not saved, so it only lives in this tab. Changing it tries again.</Notice>}

          {/* The title comes first. Keep, send and download sit beside it (under the details on a phone); when, where and the weather sit on one quiet line below. */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
            <h1 className="t-title col-span-2 sm:col-span-1">{plan.title}</h1>
            <div className="row-start-3 mt-3 flex items-center gap-2 sm:col-start-2 sm:row-start-1 sm:mt-1 sm:self-start">
              <VersionMenu sets={state.sets} index={state.index} disabled={busy} onSelect={page.select} />
              <PlanActions
                planId={page.planId}
                plan={plan}
                isKept={prefs.kept}
                isReady={isOnline && page.isOnServer === true && !plan.unopened}
                onKeep={(kept) => {
                  track("plan_save", { kept });
                  void changePrefs({ kept });
                }}
                onPdfFailed={() => toast({ text: "The PDF could not be made just now. Try again in a moment." })}
              />
            </div>
            <p className="col-span-2 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays size={15} strokeWidth={1.5} className="text-red" aria-hidden="true" /> {plan.dayName} in {cityName(plan.location)}
              </span>
              {plan.weather && <WeatherLine weather={plan.weather} />}
            </p>
          </div>
          {base.ownWords && <p className="mt-4 line-clamp-2 max-w-[680px] text-base text-muted">You asked: &ldquo;{base.request}&rdquo;</p>}

          {plan.unopened ? (
            <p role="status" className="mt-12 flex items-center gap-3 text-muted">
              <Spinner /> Opening this version
            </p>
          ) : (
            <div className={busy ? "opacity-60 transition-opacity" : "transition-opacity"}>
              <NeedsChips needs={withoutContextRepeats(plan.needs, context, { dayName: plan.dayName })} className="mt-5" />
              <div className="mt-4">
                <ContextBar
                  context={context}
                  dayName={plan.dayName}
                  timeZone={plan.timeZone}
                  disabled={busy || !isOnline}
                  applyLabel="Update plan"
                  emptyLabel="Add who, when and budget"
                  onApply={onContextChange}
                />
              </div>
              <CostLine plan={plan} context={context} />

              <Timeline
                stops={plan.timeline}
                legs={plan.legs}
                dayName={plan.dayName}
                activeLegTo={activeLegTo}
                onSelectLeg={selectLeg}
                activeId={activeId}
                onPoint={setActiveId}
                onOpen={openCard}
                reserveFor={targetOf}
              />

              {plan.sections.map((section, si) => {
                const [main, ...alternatives] = section.places;
                return (
                  <section key={`${section.heading}-${si}`} className="mt-12" aria-labelledby={`section-${si}`}>
                    <h2 id={`section-${si}`} className="t-heading">
                      {section.heading}
                    </h2>
                    {section.subtitle && <p className="mt-1 text-sm text-muted">{section.subtitle}</p>}
                    <div className="mt-4">
                      <PlaceCard
                        key={main.id}
                        place={main}
                        dayName={plan.dayName}
                        hearted={hearted.has(main.id)}
                        isNew={isNew.has(main.id)}
                        isActive={activeId === main.id}
                        onToggleHeart={onHeart}
                        onPoint={setActiveId}
                        reserve={targetOf(main.id)}
                        priority={si === 0}
                      />
                    </div>
                    <Alternatives
                      places={alternatives}
                      main={main}
                      isNew={(id) => isNew.has(id)}
                      busy={busy || !isOnline}
                      activeId={activeId}
                      updatingId={swapId}
                      onPoint={setActiveId}
                      onUse={onUse}
                    />
                  </section>
                );
              })}

              <AgentLog agent={plan.agent} />
            </div>
          )}
        </main>

        {hasMap && (
          <section className="sticky top-20 hidden overflow-hidden rounded-card border border-line bg-paper lg:block" aria-labelledby="map-heading">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
              <div>
                <h2 id="map-heading" className="t-heading">
                  Map and route
                </h2>
                <p className="text-xs text-muted">{plan.legs.length > 0 ? "Tap a line or a step to see that part of the way." : "Numbers match the cards."}</p>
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
          className="fixed bottom-[calc(var(--chat-bar-h)+12px)] right-4 z-20 inline-flex w-auto! items-center gap-2 rounded-control bg-ink px-4 py-2.5 text-sm font-semibold text-white shadow-lg lg:hidden"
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

      {!isWide && chat}
    </ReserveProvider>
  );
}
