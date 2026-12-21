"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { track } from "@/lib/analytics";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import { useIsClient } from "@/lib/useIsClient";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { PAGE_CONTAINER } from "@/components/SiteHeader";
import { Alternatives, PlaceCard } from "@/components/results/PlaceCard";
import { MapLegend, mapsConfigured, PlaceMap } from "@/components/results/PlaceMap";
import { Timeline } from "@/components/results/Timeline";

/** Tailwind's lg breakpoint, from where the map sits beside the plan. */
const MAP_BESIDE_QUERY = "(min-width: 1024px)";

const noop = () => undefined;

function MakeYourOwn({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      onClick={() => track("shared_plan_cta")}
      className={`press inline-flex min-h-11 items-center gap-2 rounded-control bg-red px-5 text-sm font-semibold text-white transition-colors hover:bg-red-dark ${className}`}
    >
      Make your own plan <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
    </Link>
  );
}

function SectionCards({ plan, activeId, onPoint }: { plan: Plan; activeId: string | null; onPoint: (id: string | null) => void }) {
  return plan.sections.map((section, si) => {
    const [main, ...alternatives] = section.places;
    return (
      <section key={`${section.heading}-${si}`} className="mt-12" aria-labelledby={`section-${si}`}>
        <h2 id={`section-${si}`} className="t-heading">
          {section.heading}
        </h2>
        {section.subtitle && <p className="mt-1 text-sm text-muted">{section.subtitle}</p>}
        <div className="mt-4">
          <PlaceCard
            place={main}
            dayName={plan.dayName}
            hearted={false}
            isNew={false}
            isActive={activeId === main.id}
            onToggleHeart={noop}
            onPoint={onPoint}
            reserve={null}
            priority={si === 0}
            readOnly
          />
        </div>
        <Alternatives places={alternatives} main={main} isNew={() => false} busy={false} activeId={activeId} updatingId={null} onPoint={onPoint} onUse={noop} readOnly />
      </section>
    );
  });
}

/** Read-only view of a plan someone sent: no chat, pins, settings or refine actions. */
export function SharedPlan({ plan }: { plan: Plan }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const mapBeside = useMediaQuery(MAP_BESIDE_QUERY);
  const isClient = useIsClient();
  const places = useMemo<PlanPlace[]>(() => plan.sections.flatMap((s) => s.places), [plan]);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    track("shared_plan_open", { places: places.length });
  }, [places.length]);

  const focusCard = (id: string) => {
    setActiveId(id);
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  // The map loads Google's script in the browser only.
  const hasMap = isClient && mapsConfigured();
  const map = <PlaceMap places={places} legs={[]} activeId={activeId} onSelect={focusCard} onPoint={setActiveId} activeLegTo={null} onSelectLeg={noop} />;

  return (
    <div className={`${PAGE_CONTAINER} gap-6 pb-16 pt-6 ${hasMap ? "lg:grid lg:grid-cols-2 lg:items-start" : ""}`}>
      <main className={hasMap ? "min-w-0" : "min-w-0 max-w-[820px]"}>
        <h1 className="t-title">{plan.title}</h1>
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-red">
          <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {plan.dayName} · {plan.location}
        </p>
        <p className="mt-3 max-w-[680px] text-base text-muted">
          Someone sent you this plan. An agent put it together from Google Maps places, and every place opens there.
        </p>

        <Timeline stops={plan.timeline} legs={[]} dayName={plan.dayName} activeLegTo={null} onSelectLeg={noop} activeId={activeId} onPoint={setActiveId} onOpen={focusCard} />

        {hasMap && !mapBeside && (
          <section className="mt-8 overflow-hidden rounded-card border border-line bg-paper" aria-label="Map of the plan">
            <div className="h-[300px]">{map}</div>
          </section>
        )}

        <SectionCards plan={plan} activeId={activeId} onPoint={setActiveId} />

        <section className="mt-12 rounded-card border border-line bg-paper p-5 sm:p-6" aria-labelledby="own-plan-heading">
          <h2 id="own-plan-heading" className="t-heading">
            Want a plan of your own?
          </h2>
          <p className="mt-1 text-sm text-muted">Say who is coming and when. The agent builds a plan like this one from real Google Maps places in about a minute.</p>
          <MakeYourOwn className="mt-4" />
        </section>

        <p className="mt-8 text-xs text-muted">Places, ratings, photos and opening hours from Google Maps.</p>
      </main>

      {hasMap && mapBeside && (
        <section className="sticky top-20 overflow-hidden rounded-card border border-line bg-paper" aria-labelledby="map-heading">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3">
            <div>
              <h2 id="map-heading" className="t-heading">
                Map
              </h2>
              <p className="text-xs text-muted">Numbers match the cards.</p>
            </div>
            <MapLegend inline />
          </div>
          <div className="h-[min(62vh,620px)]">{map}</div>
        </section>
      )}
    </div>
  );
}
