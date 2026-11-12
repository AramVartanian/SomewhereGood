"use client";

import Image from "next/image";
import { Clock, ExternalLink, Globe, Heart, MapPin, Star } from "lucide-react";
import { track } from "@/lib/analytics";
import type { PlanPlace } from "@/lib/plan/types";

interface PlaceCardProps {
  place: PlanPlace;
  pinned: boolean;
  onTogglePin: (id: string) => void;
  onFocus?: (id: string) => void;
  /** First card in the plan loads its photo eagerly for LCP. */
  priority?: boolean;
}

function WhyText({ why, highlight }: { why: string; highlight: string | null }) {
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

export function PlaceCard({ place, pinned, onTogglePin, onFocus, priority = false }: PlaceCardProps) {
  const photoAuthor = place.photo?.authors[0] ?? null;
  return (
    <article
      className="overflow-hidden rounded-[20px] border border-line bg-paper sm:grid sm:grid-cols-[200px_1fr]"
      onMouseEnter={() => onFocus?.(place.id)}
      aria-labelledby={`place-${place.id}`}
    >
      <div className="relative h-44 bg-red-soft sm:h-full sm:min-h-[200px]">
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
        <span className="absolute left-3 top-3 grid size-7 place-items-center rounded-full bg-red text-sm font-semibold text-white" aria-label={`Stop ${place.number}`}>
          {place.number}
        </span>
        <button
          type="button"
          onClick={() => onTogglePin(place.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `Unpin ${place.name}` : `Pin ${place.name} to keep it`}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/95 text-red shadow-sm transition hover:scale-105"
        >
          <Heart size={18} strokeWidth={1.5} fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        {photoAuthor && (
          <span className="absolute bottom-1.5 right-2 max-w-[90%] truncate rounded bg-black/45 px-1.5 text-[10px] text-white">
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
        <div className="flex items-start justify-between gap-3">
          <h3 id={`place-${place.id}`} className="font-serif text-[21px] leading-tight">
            {place.name}
          </h3>
          {place.price && <span className="font-medium text-ink">{place.price}</span>}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          {place.rating !== null && (
            <span className="inline-flex items-center gap-1 text-ink">
              <Star size={14} strokeWidth={1.5} className="text-red" fill="currentColor" aria-hidden="true" />
              {place.rating.toFixed(1)}
              {place.ratingCount !== null && <span className="text-muted">({place.ratingCount.toLocaleString("en-US")})</span>}
            </span>
          )}
          {place.category && <span>{place.category}</span>}
        </div>

        <p className="text-[15px] text-[#4b3c3a]">
          <WhyText why={place.why} highlight={place.highlight} />
        </p>

        <div className="flex flex-wrap gap-1.5 text-xs text-muted">
          {place.hoursOnPlannedDay && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-cream px-2 py-1">
              <Clock size={12} strokeWidth={1.5} aria-hidden="true" /> {place.hoursOnPlannedDay}
            </span>
          )}
          {place.address && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-cream px-2 py-1">
              <MapPin size={12} strokeWidth={1.5} aria-hidden="true" /> {place.address}
            </span>
          )}
        </div>

        <div className="mt-auto flex flex-wrap gap-2 pt-2">
          <a
            href={place.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("card_maps_click", { placeId: place.id })}
            className="inline-flex items-center gap-1.5 rounded-full border border-red px-3.5 py-1.5 text-sm font-semibold text-red hover:bg-red-soft"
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
        </div>
      </div>
    </article>
  );
}
