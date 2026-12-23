"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Heart, HeartHandshake, Star } from "lucide-react";
import { placeLibrary, placesByCity, type PlaceEntry } from "@/lib/places/library";
import type { SavedPlaceInfo } from "@/lib/places/saved";
import { browserStorage, saveDraft } from "@/lib/plan/url";
import { useIsClient } from "@/lib/useIsClient";
import { usePlaces } from "@/lib/useLibrary";
import { Spinner } from "@/components/thinking/ThinkingScreen";
import { HoldButton } from "@/components/ui/HoldButton";
import { EmptyList, LIST_BUTTON, ListPanel } from "./ListPage";

type Infos = ReadonlyMap<string, SavedPlaceInfo>;

async function fetchInfos(ids: string[]): Promise<Infos | null> {
  try {
    const res = await fetch("/api/places", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
    if (!res.ok) return null;
    const { places } = (await res.json()) as { places: SavedPlaceInfo[] };
    return new Map(places.map((p) => [p.id, p]));
  } catch {
    return null;
  }
}

/** Current names and ratings: all of them on opening the page, later only for hearts added meanwhile. */
function useInfos(entries: readonly PlaceEntry[]) {
  /** Null for a place Google no longer has. */
  const [infos, setInfos] = useState<ReadonlyMap<string, SavedPlaceInfo | null>>(new Map());
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const missing = entries.filter((e) => !infos.has(e.id)).map((e) => e.id).join(",");
  useEffect(() => {
    if (!missing) return;
    let isCurrent = true;
    setHasFailed(false);
    const ids = missing.split(",");
    void fetchInfos(ids).then((found) => {
      if (!isCurrent) return;
      setHasFailed(found === null);
      if (found) setInfos((known) => new Map([...known, ...ids.map((id) => [id, found.get(id) ?? null] as const)]));
    });
    return () => {
      isCurrent = false;
    };
  }, [attempt, missing]);
  return { infos, isLoading: missing !== "", hasFailed, retry: () => setAttempt((n) => n + 1) };
}

function PlaceRow({ entry, info, onPlan }: { entry: PlaceEntry; info: SavedPlaceInfo | undefined; onPlan: (entry: PlaceEntry, name: string) => void }) {
  return (
    <li className="flex flex-col rounded-card border border-line bg-paper p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-snug text-ink">{info?.name ?? "No longer on Google Maps"}</h3>
          {info && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
              {info.rating !== null && (
                <span className="inline-flex items-center gap-1 tabular-nums text-ink">
                  <Star size={14} strokeWidth={1.5} className="text-red" fill="currentColor" aria-hidden="true" />
                  {info.rating.toFixed(1)}
                  {info.ratingCount !== null && <span className="text-muted">({info.ratingCount.toLocaleString("en-US")})</span>}
                </span>
              )}
              {info.category && <span>{info.category}</span>}
            </p>
          )}
          {info && <p className="mt-1.5 text-sm text-ink">{entry.why}</p>}
        </div>
        <HoldButton
          label={`Remove ${info?.name ?? "this place"}`}
          onConfirm={() => placeLibrary.remove(entry.id)}
          hint="Hold"
          title="Hold to remove from Your places"
          className="press grid size-11 flex-none place-items-center rounded-full text-xs font-medium text-red transition-colors hover:bg-red-soft"
        >
          <Heart size={19} strokeWidth={1.5} fill="currentColor" aria-hidden="true" />
        </HoldButton>
      </div>
      {info && (
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          <button type="button" onClick={() => onPlan(entry, info.name)} className={`${LIST_BUTTON} border-red bg-red font-semibold text-white hover:bg-red-dark`}>
            Plan a day around this <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <a href={info.googleMapsUri} target="_blank" rel="noopener noreferrer" className={`${LIST_BUTTON} border-line bg-paper text-ink hover:border-red hover:text-red`}>
            Google Maps <ExternalLink size={13} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>
      )}
    </li>
  );
}

export function PlacesList() {
  const router = useRouter();
  const isClient = useIsClient();
  const entries = usePlaces();
  const { infos, isLoading, hasFailed, retry } = useInfos(entries);
  const cities = useMemo(() => placesByCity(entries), [entries]);

  const onPlan = (entry: PlaceEntry, name: string) => {
    saveDraft(browserStorage(), { location: entry.location, text: `A day around ${name}` });
    router.push("/");
  };

  if (!isClient) return null;
  if (entries.length === 0) {
    return (
      <EmptyList Icon={HeartHandshake} title="No places yet">
        Tap the heart on a place in a plan. It is kept here, and the agent keeps it when you change that plan.
      </EmptyList>
    );
  }
  if (hasFailed) {
    return (
      <p role="alert" className="rounded-card bg-cream p-5 text-base text-muted shadow-[var(--shadow-pop)]">
        Your places are still here, but Google Maps did not answer.{" "}
        <button type="button" onClick={retry} className="font-semibold text-red underline underline-offset-4">
          Try again
        </button>
      </p>
    );
  }
  if (isLoading) {
    return (
      <p role="status" className="flex items-center gap-3 rounded-card bg-cream p-5 text-muted shadow-[var(--shadow-pop)]">
        <Spinner /> Opening your places
      </p>
    );
  }
  return (
    <>
      {cities.map(({ city, places }) => (
        <ListPanel key={city} id={`places-${city.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} title={city} note={`${places.length} ${places.length === 1 ? "place" : "places"}`}>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {places.map((entry) => (
              <PlaceRow key={entry.id} entry={entry} info={infos.get(entry.id) ?? undefined} onPlan={onPlan} />
            ))}
          </ul>
        </ListPanel>
      ))}
      <p className="px-1 text-xs text-white/60">Names and ratings from Google Maps.</p>
    </>
  );
}
