"use client";

import Image from "next/image";
import { Clock, ExternalLink, Heart, MapPin, Star } from "lucide-react";
import { track } from "@/lib/analytics";
import { priceText } from "@/lib/plan/cost";
import type { PlanPlace } from "@/lib/plan/types";
import { isBookable } from "@/lib/booking/wish";
import type { SendFn } from "./ChatPanel";
import { ReserveButton, ReservePanel, useReserve, type ReserveContext } from "./Reserve";

interface PlaceCardProps {
  place: PlanPlace;
  dayName: string;
  pinned: boolean;
  isNew: boolean;
  onTogglePin: (id: string) => void;
  onFocus: (id: string) => void;
  /** The saved plan and what to book, for the Reserve lookup. */
  reserve: ReserveContext;
  /** First card loads its photo eagerly for LCP. */
  priority?: boolean;
  /** Shared view: no pin, Reserve or refine actions. */
  readOnly?: boolean;
}

export function WhyText({ why, highlight }: { why: string; highlight: string | null }) {
  if (!highlight) return <>{why}</>;
  const at = why.indexOf(highlight);
  if (at === -1) return <>{why}</>;
  return (
    <>
      {why.slice(0, at)}
      <mark className="bg-red-soft px-0.5 text-ink">{highlight}</mark>
      {why.slice(at + highlight.length)}
    </>
  );
}

export function Rating({ place }: { place: PlanPlace }) {
  if (place.rating === null) return null;
  return (
    <span className="inline-flex items-center gap-1 tabular-nums text-ink">
      <Star size={14} strokeWidth={1.5} className="text-red" fill="currentColor" aria-hidden="true" />
      {place.rating.toFixed(1)}
      {place.ratingCount !== null && <span className="text-muted">({place.ratingCount.toLocaleString("en-US")})</span>}
    </span>
  );
}

/** One status line: the opening window that matters for the planned time, with a green or red dot. */
function OpenStatus({ place, dayName }: { place: PlanPlace; dayName: string }) {
  if (place.openAtPlannedTime === false) {
    return (
      <p className="flex items-center gap-2 text-sm text-ink">
        <span className="size-2 flex-none rounded-full bg-red" aria-hidden="true" />
        <span>
          Closed at {place.plannedTime} on {dayName}
          {place.opensAt && <span className="text-muted"> · opens {place.opensAt}</span>}
        </span>
      </p>
    );
  }
  if (place.openAtPlannedTime) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <span className="size-2 flex-none rounded-full bg-[#2E7D4F]" aria-hidden="true" />
        <span className="tabular-nums">
          Open at {place.plannedTime} · {place.openUntil ? `until ${place.openUntil}` : "open all day and night"}
        </span>
      </p>
    );
  }
  if (!place.hoursOnPlannedDay) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <Clock size={13} strokeWidth={1.5} className="flex-none" aria-hidden="true" />
      <span className="tabular-nums">
        {dayName}: {place.hoursOnPlannedDay}
      </span>
    </p>
  );
}

/** One quiet line: star, rating, count, then category. */
function MetaLine({ place, className = "" }: { place: PlanPlace; className?: string }) {
  if (place.rating === null && !place.category) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-2 text-sm text-muted ${className}`}>
      <Rating place={place} />
      {place.rating !== null && place.category && <span aria-hidden="true">·</span>}
      {place.category && <span>{place.category}</span>}
    </p>
  );
}

function NewBadge() {
  return <span className="pill pill-xs flex-none bg-red text-xs font-medium text-white"><span>New</span></span>;
}

function PhotoAttribution({ place }: { place: PlanPlace }) {
  const author = place.photo?.authors[0] ?? null;
  if (!author) return null;
  return (
    <span className="absolute bottom-1.5 right-2 max-w-[90%] truncate rounded-full bg-black/60 px-2 text-xs text-white">
      Photo:{" "}
      {author.uri ? (
        <a href={author.uri} target="_blank" rel="noopener noreferrer" className="underline">
          {author.name}
        </a>
      ) : (
        author.name
      )}
    </span>
  );
}

function CardPhoto({ place, pinned, priority, readOnly, onTogglePin }: Pick<PlaceCardProps, "place" | "pinned" | "readOnly" | "onTogglePin"> & { priority: boolean }) {
  return (
    <div className="relative h-48 bg-red-soft sm:h-full sm:min-h-[200px]">
      {place.photo ? (
        <Image
          src={`/api/photo?name=${encodeURIComponent(place.photo.name)}&w=800`}
          alt={`Photo of ${place.name}`}
          fill
          unoptimized
          priority={priority}
          sizes="(min-width: 640px) 200px, 100vw"
          className="object-cover"
        />
      ) : (
        <div className="grid h-full place-items-center text-red">
          <MapPin size={36} strokeWidth={1.5} aria-hidden="true" />
        </div>
      )}
      <span className="absolute left-3 top-3 grid size-8 place-items-center rounded-full bg-red text-sm font-semibold text-white shadow" aria-label={`Stop ${place.pinLabel}`}>
        {place.pinLabel}
      </span>
      {!readOnly && (
        <button
          type="button"
          onClick={() => onTogglePin(place.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `Unpin ${place.name}` : `Pin ${place.name} to keep it`}
          className="press absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white text-red shadow-sm"
        >
          <Heart size={18} strokeWidth={1.5} fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      )}
      <PhotoAttribution place={place} />
    </div>
  );
}

/**
 * A main pick, in a fixed order: time and name (price at the edge), one meta line,
 * the why in two lines at most, one status line, then Google Maps and Reserve.
 */
export function PlaceCard({ place, dayName, pinned, isNew, onTogglePin, onFocus, reserve, priority = false, readOnly = false }: PlaceCardProps) {
  const booking = useReserve(place.id, reserve);
  const price = priceText(place);
  return (
    <article
      id={`card-${place.id}`}
      className="scroll-mt-24 overflow-hidden rounded-card border border-line bg-paper transition-shadow hover:shadow-[0_8px_24px_rgba(120,40,40,0.08)] sm:grid sm:grid-cols-[200px_1fr]"
      onMouseEnter={() => onFocus(place.id)}
      aria-labelledby={`place-${place.id}`}
    >
      <CardPhoto place={place} pinned={pinned} priority={priority} readOnly={readOnly} onTogglePin={onTogglePin} />

      <div className="flex min-w-0 flex-col p-4 sm:p-5">
        <div className="flex items-baseline gap-2">
          {place.plannedTime && <span className="flex-none text-sm font-semibold tabular-nums text-red">{place.plannedTime}</span>}
          <h3 id={`place-${place.id}`} className="min-w-0 flex-1 text-lg font-semibold leading-snug text-ink">
            {place.name}
          </h3>
          {isNew && <NewBadge />}
          {price && <span className="flex-none whitespace-nowrap text-sm font-medium tabular-nums text-ink">{price}</span>}
        </div>
        <MetaLine place={place} className="mt-1" />
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-ink">
          <WhyText why={place.why} highlight={place.highlight} />
        </p>
        <div className="mt-2">
          <OpenStatus place={place} dayName={dayName} />
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-4">
          <a
            href={place.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("card_maps_click", { placeId: place.id })}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-red underline-offset-4 hover:underline sm:min-h-9"
          >
            Open in Google Maps <ExternalLink size={13} strokeWidth={1.5} aria-hidden="true" />
          </a>
          {!readOnly && isBookable(place) && <ReserveButton onClick={booking.start} busy={booking.state.phase === "checking"} />}
        </div>
        <ReservePanel state={booking.state} placeId={place.id} placeName={place.name} wish={reserve.wish} />
      </div>
    </article>
  );
}

interface AltCardProps {
  place: PlanPlace;
  main: PlanPlace;
  isNew: boolean;
  busy: boolean;
  onFocus: (id: string) => void;
  onAction: SendFn;
  readOnly?: boolean;
}

/** Compact alternative under the main pick. */
export function AltCard({ place, main, isNew, busy, onFocus, onAction, readOnly = false }: AltCardProps) {
  return (
    <article
      id={`card-${place.id}`}
      onMouseEnter={() => onFocus(place.id)}
      className="flex scroll-mt-24 gap-3 rounded-card border border-line bg-paper p-3 sm:p-4"
      aria-labelledby={`place-${place.id}`}
    >
      <span className="grid h-7 min-w-7 flex-none place-items-center rounded-full border-2 border-red bg-white px-1 text-xs font-semibold text-red">{place.pinLabel}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <h4 id={`place-${place.id}`} className="min-w-0 flex-1 text-base font-semibold leading-snug text-ink">
            {place.name}
          </h4>
          {isNew && <NewBadge />}
          {priceText(place) && <span className="flex-none whitespace-nowrap text-sm font-medium tabular-nums text-ink">{priceText(place)}</span>}
        </div>
        <MetaLine place={place} className="mt-0.5" />
        <p className="mt-1 line-clamp-2 text-sm text-ink">
          <WhyText why={place.why} highlight={place.highlight} />
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {!readOnly && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(`Use ${place.name} instead`, `Use ${place.name} instead of ${main.name} as the main pick for this part of the plan. Keep every other stop.`)}
              className="inline-flex min-h-9 items-center rounded-control bg-red px-3 text-sm font-semibold text-white hover:bg-red-dark disabled:opacity-40"
            >
              Use instead
            </button>
          )}
          <a
            href={place.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("card_maps_click", { placeId: place.id, alternative: true })}
            className="inline-flex min-h-9 items-center gap-1 rounded-control border border-line bg-paper px-3 text-sm font-medium text-ink hover:border-red hover:text-red"
          >
            Maps <ExternalLink size={12} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

interface AlternativesProps extends Omit<AltCardProps, "place" | "isNew"> {
  places: PlanPlace[];
  isNew: (id: string) => boolean;
}

/** "Or try" under a main pick, on the same left edge as the card above it. */
export function Alternatives({ places, isNew, ...rest }: AlternativesProps) {
  if (places.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="text-sm font-medium text-muted">Or try</p>
      <div className="mt-2 grid gap-2">
        {places.map((alt) => (
          <AltCard key={alt.id} place={alt} isNew={isNew(alt.id)} {...rest} />
        ))}
      </div>
    </div>
  );
}
