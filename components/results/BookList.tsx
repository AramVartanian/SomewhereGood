"use client";

import { track } from "@/lib/analytics";
import { bookAhead } from "@/lib/booking/advice";
import type { ReserveState } from "@/lib/booking/reserveState";
import { bookHeading } from "@/lib/booking/stops";
import { providerLine } from "@/lib/booking/wish";
import { FAILURE_TEXT, FoundAction, ReserveButton, useReserve } from "./Reserve";
import type { ReserveTarget } from "./ReserveControls";

/** The muted line under the name: the booking system once known, else a reason to book ahead. */
function noteFor(state: ReserveState, target: ReserveTarget, dayName: string): string | null {
  if (state.phase === "found") return providerLine(state.link, target.context.wish);
  if (state.phase === "failed") return FAILURE_TEXT[state.reason];
  return bookAhead(target.place, dayName, target.context.wish.partySize);
}

function BookRow({ target, dayName }: { target: ReserveTarget; dayName: string }) {
  const { place, context } = target;
  const booking = useReserve(place.id, context);
  const reserve = () => {
    booking.start();
    track("book_list_open", { placeId: place.id });
  };
  const { state } = booking;
  const note = noteFor(state, target, dayName);
  const found = state.phase === "found" ? <FoundAction link={state.link} placeId={place.id} /> : null;
  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0 pt-0.5 text-sm sm:pt-2">
        <p className="font-semibold text-ink">
          {place.plannedTime && <span className="mr-2 tabular-nums text-red">{place.plannedTime}</span>}
          {place.name}
        </p>
        {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
      </div>
      {/* After a lookup the action is the result itself; a place with no way to book keeps only its note. */}
      <div className="flex-none" role="status" aria-live="polite">
        {state.phase === "found" ? found : <ReserveButton onClick={reserve} busy={state.phase === "checking"} label={state.phase === "failed" ? "Try again" : "Reserve"} />}
      </div>
    </li>
  );
}

/** The places of the plan that can be booked, in order, at the end of the plan. */
export function BookList({ targets, dayName }: { targets: ReserveTarget[]; dayName: string }) {
  if (targets.length === 0) return null;
  return (
    <section className="mt-12" aria-labelledby="book-heading" data-testid="book-list">
      <h2 id="book-heading" className="t-heading">
        {bookHeading(targets.length)}
      </h2>
      <p className="mt-1 text-sm text-muted">
        Each button opens the restaurant&apos;s own booking page, set to your day and group size where their system allows it. Nothing is booked until you confirm there.
      </p>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {targets.map((target) => (
          <BookRow key={target.place.id} target={target} dayName={dayName} />
        ))}
      </ul>
    </section>
  );
}
