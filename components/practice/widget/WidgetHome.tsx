"use client";

import { useCallback, useState } from "react";
import { practiceHref, type PracticeRun } from "@/lib/booking/practice/params";
import { PracticeNote } from "@/components/practice/shared/PracticeNote";
import { usePracticeRun } from "@/components/practice/shared/usePracticeRun";
import { BookingOverlay } from "./BookingOverlay";
import { CookieBanner } from "./CookieBanner";
import { PILL, RESTAURANT_NAME, WIDGET_PATHS } from "./theme";

const SITE = "widget";

const DISHES = [
  { name: "Charred leeks", note: "Smoked almond, brown butter", price: "CHF 16" },
  { name: "Lake perch", note: "Fennel, lemon, new potatoes", price: "CHF 34" },
  { name: "Burnt honey tart", note: "Sour cream, sea salt", price: "CHF 13" },
] as const;

function MenuTeaser() {
  return (
    <section aria-labelledby="widget-menu" className="mx-auto max-w-3xl px-5 py-12">
      <h2 id="widget-menu" className="text-2xl font-semibold text-zinc-900">
        On the menu this week
      </h2>
      <ul className="mt-5 divide-y divide-zinc-200">
        {DISHES.map((dish) => (
          <li key={dish.name} className="flex items-baseline justify-between gap-4 py-4">
            <span>
              <span className="block font-medium text-zinc-900">{dish.name}</span>
              <span className="block text-sm text-zinc-600">{dish.note}</span>
            </span>
            <span className="shrink-0 text-sm tabular-nums text-zinc-700">{dish.price}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-zinc-600">Open for lunch and dinner. Groups larger than 8, please call.</p>
    </section>
  );
}

/** The restaurant homepage of the embedded site: hero, menu teaser, cookie banner and the overlay with the booking frame. */
export function WidgetHome({ run }: { run: PracticeRun }) {
  const { hasReportError } = usePracticeRun(SITE, run.runId, { step: "start" });
  const [isBannerShown, setIsBannerShown] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const closeOverlay = useCallback(() => setIsBooking(false), []);
  // On a phone the button floats above the bottom edge, where the cookie banner lies over its lower half.
  const floating = isBannerShown ? "bottom-28" : "bottom-4";

  return (
    <div className="min-h-dvh bg-zinc-50 pb-24 sm:pb-0">
      <PracticeNote run={run} hasReportError={hasReportError} />
      <main data-step="start">
        <section className="bg-zinc-900 px-5 py-16 text-zinc-50 sm:py-24">
          <div className="mx-auto max-w-3xl">
            <p className="text-sm uppercase tracking-[0.2em] text-amber-400">Wood fire and lake fish</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">{RESTAURANT_NAME}</h1>
            <p className="mt-4 max-w-xl text-base text-zinc-300">A small room by the water with one long counter and a short menu that changes every week.</p>
            <button type="button" onClick={() => setIsBooking(true)} className={`${PILL} fixed inset-x-4 z-30 bg-amber-400 text-zinc-950 shadow-lg hover:bg-amber-300 sm:static sm:mt-8 sm:shadow-none ${floating}`}>
              Book a table
            </button>
          </div>
        </section>
        <MenuTeaser />
      </main>
      {isBannerShown && <CookieBanner onChoice={() => setIsBannerShown(false)} />}
      {isBooking && <BookingOverlay src={practiceHref(WIDGET_PATHS.frame, run)} onClose={closeOverlay} />}
    </div>
  );
}
