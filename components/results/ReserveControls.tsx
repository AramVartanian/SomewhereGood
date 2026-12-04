"use client";

import { CalendarCheck } from "lucide-react";
import type { PlanPlace } from "@/lib/plan/types";
import { ReservePanel, useReserve, type ReserveContext } from "./Reserve";

/** A bookable place and what to ask for, as the timeline and the list receive it. */
export interface ReserveTarget {
  place: PlanPlace;
  context: ReserveContext;
}

interface ReserveTargetProps {
  target: ReserveTarget;
  /** Runs when the visitor taps Reserve, after the lookup starts. */
  onUse?: (place: PlanPlace) => void;
  /** Accessible name when the default "Reserve at <place>" would repeat another control's name. */
  label?: string;
}

/**
 * The timeline's Reserve: an icon button on phones, icon and word from the sm
 * breakpoint up. It shares its lookup with the card and the list.
 */
export function StopReserveButton({ target, onUse, label }: ReserveTargetProps) {
  const { place, context } = target;
  const booking = useReserve(place.id, context);
  return (
    <button
      type="button"
      aria-label={label ?? `Reserve at ${place.name}`}
      disabled={booking.state.phase === "checking"}
      onClick={() => {
        booking.start();
        onUse?.(place);
      }}
      className="inline-flex size-11 flex-none items-center justify-center gap-1.5 rounded-md border border-line text-sm text-ink hover:border-red hover:text-red disabled:opacity-60 sm:h-9 sm:w-auto sm:px-3.5"
    >
      <CalendarCheck size={14} strokeWidth={1.5} aria-hidden="true" />
      <span className="hidden sm:inline">Reserve</span>
    </button>
  );
}

/** The panel of a place, wherever its Reserve was tapped. */
export function PlacePanel({ target }: { target: ReserveTarget }) {
  const { place, context } = target;
  const booking = useReserve(place.id, context);
  return <ReservePanel state={booking.state} placeId={place.id} placeName={place.name} wish={context.wish} />;
}
