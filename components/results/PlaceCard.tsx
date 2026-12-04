"use client";

import Image from "next/image";
import { ArrowLeftRight, CalendarClock, Clock, ExternalLink, Globe, Heart, MapPin, PiggyBank, Star } from "lucide-react";
import { track } from "@/lib/analytics";
import { priceText } from "@/lib/plan/cost";
import type { PlanPlace } from "@/lib/plan/types";
import { legChip } from "@/lib/routes/describe";
import type { RouteLeg } from "@/lib/routes/types";
import { bookAhead } from "@/lib/booking/advice";
import { isBookable } from "@/lib/booking/wish";
import type { SendFn } from "./ChatPanel";
import { ReserveButton, ReservePanel, useReserve, type ReserveContext } from "./Reserve";

interface PlaceCardProps {
  place: PlanPlace;
  dayName: string;
  /** How you get here from the previous stop. */
  leg: RouteLeg | undefined;
  pinned: boolean;
  isNew: boolean;
  busy: boolean;
  onTogglePin: (id: string) => void;
  onFocus: (id: string) => void;
  onAction: SendFn;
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
      <mark className="rounded bg-red-soft px-0.5 text-ink">{highlight}</mark>
      {why.slice(at + highlight.length)}
    </>
  );
}

export function Rating({ place }: { place: PlanPlace }) {
  if (place.rating === null) return null;
  return (
    <span className="inline-flex items-center gap-1 text-ink">
      <Star size={14} strokeWidth={1.5} className="text-red" fill="currentColor" aria-hidden="true" />
      {place.rating.toFixed(1)}
      {place.ratingCount !== null && <span className="text-muted">({place.ratingCount.toLocaleString("en-US")})</span>}
    </span>
  );
}

/** Only the opening window that matters for the planned time, not the whole day. */
function OpenStatus({ place, dayName }: { place: PlanPlace; dayName: string }) {
  if (place.openAtPlannedTime === false) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-soft px-2 py-1 font-medium text-red">
        <Clock size={12} strokeWidth={1.75} aria-hidden="true" /> Closed at {place.plannedTime} on {dayName}
        {place.opensAt && <span className="font-normal">· opens {place.opensAt}</span>}
      </span>
    );
  }
  if (place.openAtPlannedTime) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-cream px-2 py-1">
        <span className="size-2 rounded-full bg-[#2E7D4F]" aria-hidden="true" />
        Open at {place.plannedTime} · {place.openUntil ? `until ${place.openUntil}` : "open all day and night"}
      </span>
    );
  }
  if (!place.hoursOnPlannedDay) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-cream px-2 py-1">
      <Clock size={12} strokeWidth={1.5} aria-hidden="true" /> {dayName}: {place.hoursOnPlannedDay}
    </span>
  );
}

export function PlaceCard({ place, dayName, leg, pinned, isNew, busy, onTogglePin, onFocus, onAction, reserve, priority = false, readOnly = false }: PlaceCardProps) {
  const photoAuthor = place.photo?.authors[0] ?? null;
  const booking = useReserve(place.id, reserve);
  const advice = bookAhead(place, dayName, reserve.wish.partySize);
  const swap = () => onAction(`Swap ${place.name}`, `Replace ${place.name} with a different option for the same part of the plan. Keep every other stop.`);
  const cheaper = () => onAction(`Cheaper than ${place.name}`, `Find something like ${place.name} but cheaper. Keep every other stop.`);
  return (
    <article
      id={`card-${place.id}`}
      className="scroll-mt-24 overflow-hidden rounded-[20px] border border-line bg-paper transition-shadow hover:shadow-[0_8px_24px_rgba(120,40,40,0.08)] sm:grid sm:grid-cols-[220px_1fr]"
      onMouseEnter={() => onFocus(place.id)}
      aria-labelledby={`place-${place.id}`}
    >
      <div className="relative h-48 bg-red-soft sm:h-full sm:min-h-[240px]">
        {place.photo ? (
          <Image
            src={`/api/photo?name=${encodeURIComponent(place.photo.name)}&w=800`}
            alt={`Photo of ${place.name}`}
            fill
            unoptimized
            priority={priority}
            sizes="(min-width: 640px) 220px, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="grid h-full place-items-center text-red">
            <MapPin size={36} strokeWidth={1.5} aria-hidden="true" />
          </div>
        )}
        <span className="absolute left-3 top-3 grid size-8 place-items-center rounded-full bg-red text-sm font-semibold text-paper shadow" aria-label={`Stop ${place.pinLabel}`}>
          {place.pinLabel}
        </span>
        {!readOnly && (
          <button
            type="button"
            onClick={() => onTogglePin(place.id)}
            aria-pressed={pinned}
            aria-label={pinned ? `Unpin ${place.name}` : `Pin ${place.name} to keep it`}
            className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/95 text-red shadow-sm transition hover:scale-105"
          >
            <Heart size={18} strokeWidth={1.5} fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        )}
        {photoAuthor && (
          <span className="absolute bottom-1.5 right-2 max-w-[90%] truncate rounded bg-black/45 px-1.5 text-xs text-white">
            Photo:{" "}
            {photoAuthor.uri ? (
              <a href={photoAuthor.uri} target="_blank" rel="noopener noreferrer" className="underline">
                {photoAuthor.name}
              </a>
            ) : (
              photoAuthor.name
            )}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2 p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted">
          {place.plannedTime && <span className="font-semibold text-red">{place.plannedTime}</span>}
          {leg && <span>· {legChip(leg)} from the last stop</span>}
          {isNew && <span className="rounded-full bg-red px-2 py-0.5 text-xs font-medium text-paper">New</span>}
        </div>
        <div className="flex items-start justify-between gap-3">
          <h3 id={`place-${place.id}`} className="text-lg font-semibold leading-snug text-ink">
            {place.name}
          </h3>
          {priceText(place) && <span className="flex-none whitespace-nowrap text-sm font-medium text-ink">{priceText(place)}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <Rating place={place} />
          {place.category && <span>{place.category}</span>}
        </div>
        <p className="text-sm leading-relaxed text-ink">
          <WhyText why={place.why} highlight={place.highlight} />
        </p>
        <div className="flex flex-wrap gap-1.5 text-xs text-muted">
          <OpenStatus place={place} dayName={dayName} />
          {place.address && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-cream px-2 py-1">
              <MapPin size={12} strokeWidth={1.5} aria-hidden="true" /> {place.address}
            </span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <a
            href={place.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("card_maps_click", { placeId: place.id })}
            className="inline-flex items-center gap-1.5 rounded-full border border-red px-3.5 py-1.5 text-sm font-medium text-red hover:bg-red-soft"
          >
            Open in Google Maps <ExternalLink size={13} strokeWidth={1.5} aria-hidden="true" />
          </a>
          {place.websiteUri && (
            <a
              href={place.websiteUri}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("card_website_click", { placeId: place.id })}
              className="inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm text-ink hover:border-red hover:text-red"
            >
              <Globe size={13} strokeWidth={1.5} aria-hidden="true" /> Website
            </a>
          )}
          {!readOnly && isBookable(place) && <ReserveButton onClick={booking.start} busy={booking.state.phase === "checking"} />}
          {!readOnly && <span className="ml-auto flex gap-1">
            <button type="button" disabled={busy} onClick={swap} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm text-muted hover:bg-red-soft hover:text-red disabled:opacity-40">
              <ArrowLeftRight size={14} strokeWidth={1.5} aria-hidden="true" /> Swap
            </button>
            <button type="button" disabled={busy} onClick={cheaper} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm text-muted hover:bg-red-soft hover:text-red disabled:opacity-40">
              <PiggyBank size={14} strokeWidth={1.5} aria-hidden="true" /> Cheaper
            </button>
          </span>}
        </div>
        {advice && (
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <CalendarClock size={14} strokeWidth={1.5} className="flex-none" aria-hidden="true" /> {advice}
          </p>
        )}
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
      className="flex scroll-mt-24 gap-3 rounded-2xl border border-line bg-paper/70 p-3"
      aria-labelledby={`place-${place.id}`}
    >
      <span className="grid h-7 min-w-7 flex-none place-items-center rounded-full border-2 border-red bg-white px-1 text-xs font-semibold text-red">{place.pinLabel}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <h4 id={`place-${place.id}`} className="text-base font-semibold leading-snug text-ink">
            {place.name}
          </h4>
          {isNew && <span className="rounded-full bg-red px-2 py-0.5 text-xs font-medium text-paper">New</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted">
          <Rating place={place} />
          {priceText(place) && <span>{priceText(place)}</span>}
          {place.category && <span>{place.category}</span>}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-ink">
          <WhyText why={place.why} highlight={place.highlight} />
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {!readOnly && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAction(`Use ${place.name} instead`, `Use ${place.name} instead of ${main.name} as the main pick for this part of the plan. Keep every other stop.`)}
              className="rounded-full bg-red px-3 py-1 text-sm font-semibold text-white hover:bg-red-dark disabled:opacity-40"
            >
              Use instead
            </button>
          )}
          <a
            href={place.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("card_maps_click", { placeId: place.id, alternative: true })}
            className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-sm text-ink hover:border-red hover:text-red"
          >
            Maps <ExternalLink size={12} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}
