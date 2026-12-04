"use client";

import { track } from "@/lib/analytics";
import { bookHeading, bookLine } from "@/lib/booking/stops";
import { PlacePanel, StopReserveButton, type ReserveTarget } from "./ReserveControls";

function BookRow({ target }: { target: ReserveTarget }) {
  const { place } = target;
  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-base font-semibold text-ink">{bookLine(place)}</span>
        {/* The same bordered Reserve as on the timeline, so the list reads as a set of actions. */}
        <StopReserveButton target={target} label={`Reserve ${place.name}`} onUse={(p) => track("book_list_open", { placeId: p.id })} />
      </div>
      <PlacePanel target={target} />
    </li>
  );
}

/** The places of the plan that can be booked, in order, at the end of the plan. */
export function BookList({ targets }: { targets: ReserveTarget[] }) {
  if (targets.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby="book-heading" data-testid="book-list">
      <h2 id="book-heading" className="t-heading">
        {bookHeading(targets.length)}
      </h2>
      <p className="mt-0.5 text-sm text-muted">
        Each button opens the restaurant&apos;s own booking page, set to your day and group size where their system allows it. Nothing is booked until you confirm there.
      </p>
      <ul className="mt-2 divide-y divide-line">
        {targets.map((target) => (
          <BookRow key={target.place.id} target={target} />
        ))}
      </ul>
    </section>
  );
}
