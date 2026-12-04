"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Send } from "lucide-react";
import { track } from "@/lib/analytics";
import { wishFor } from "@/lib/booking/wish";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import { useIsClient } from "@/lib/useIsClient";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { PAGE_CONTAINER } from "@/components/SiteHeader";
import { AltCard, PlaceCard } from "@/components/results/PlaceCard";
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
      className={`inline-flex items-center gap-2 rounded-full bg-red px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-dark ${className}`}
    >
      Make your own plan <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
    </Link>
  );
}

function SectionCards({ plan, onFocus }: { plan: Plan; onFocus: (id: string) => void }) {
  const now = useMemo(() => new Date(), []);
  return plan.sections.map((section, si) => {
    const [main, ...alternatives] = section.places;
    return (
      <section key={`${section.heading}-${si}`} className="mt-10" aria-labelledby={`section-${si}`}>
        <h2 id={`section-${si}`} className="t-heading">
          {section.heading}
        </h2>
        {section.subtitle && <p className="mt-0.5 text-sm text-muted">{section.subtitle}</p>}
        <div className="mt-4">
          <PlaceCard
            place={main}
            dayName={plan.dayName}
            leg={undefined}
            pinned={false}
            isNew={false}
            busy={false}
            onTogglePin={noop}
            onFocus={onFocus}
            onAction={noop}
            reserve={{ searchId: plan.searchId, wish: wishFor(main, plan.dayName, null, now) }}
            priority={si === 0}
            readOnly
          />
        </div>
        {alternatives.length > 0 && (
          <div className="mt-3 pl-3 sm:pl-6">
            <p className="mb-2 text-sm font-medium text-muted">Or try</p>
            <div className="grid gap-2">
              {alternatives.map((alt) => (
                <AltCard key={alt.id} place={alt} main={main} isNew={false} busy={false} onFocus={onFocus} onAction={noop} readOnly />
              ))}
            </div>
          </div>
        )}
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
  const map = <PlaceMap places={places} legs={[]} activeId={activeId} onSelect={focusCard} activeLegTo={null} onSelectLeg={noop} />;

  return (
    <div className={`${PAGE_CONTAINER} gap-6 pb-16 pt-6 ${hasMap ? "lg:grid lg:grid-cols-2 lg:items-start" : ""}`}>
      <main className={hasMap ? "min-w-0" : "min-w-0 max-w-[820px]"}>
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-red">
          <Send size={14} strokeWidth={1.5} aria-hidden="true" /> A plan from a friend
        </p>
        <h1 className="mt-2 t-title">{plan.title}</h1>
        <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-red">
          <CalendarDays size={14} strokeWidth={1.5} aria-hidden="true" /> {plan.dayName} · {plan.location}
        </p>
        <p className="mt-3 max-w-[680px] text-base text-muted">
          Someone put this together and wanted you to see it. Every place is real and opens in Google Maps.
        </p>
        <MakeYourOwn className="mt-5" />

        <Timeline stops={plan.timeline} legs={[]} dayName={plan.dayName} activeLegTo={null} onSelectLeg={noop} />

        {hasMap && !mapBeside && (
          <section className="mt-8 overflow-hidden rounded-[20px] border border-line bg-paper" aria-label="Map of the plan">
            <div className="h-[300px]">{map}</div>
          </section>
        )}

        <SectionCards plan={plan} onFocus={setActiveId} />

        <section className="mt-12 rounded-[20px] border border-line bg-paper p-5 sm:p-6" aria-labelledby="own-plan-heading">
          <h2 id="own-plan-heading" className="t-heading">
            Hosting someone in Zurich?
          </h2>
          <p className="mt-1 text-sm text-muted">Tell us who is coming and what they like. You get a plan like this one, with real places, in about a minute.</p>
          <MakeYourOwn className="mt-4" />
        </section>

        <p className="mt-8 text-xs text-muted">Places, ratings, photos and opening hours from Google Maps.</p>
      </main>

      {hasMap && mapBeside && (
        <section className="sticky top-20 overflow-hidden rounded-[20px] border border-line bg-paper" aria-labelledby="map-heading">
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
