"use client";

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { AdvancedMarker, APILoadingStatus, APIProvider, Map, Polyline, useApiLoadingStatus, useMap } from "@vis.gl/react-google-maps";
import { Footprints, MapPin, TramFront } from "lucide-react";
import type { PlanPlace } from "@/lib/plan/types";
import { segmentLabel } from "@/lib/routes/describe";
import { fitPoints } from "@/lib/routes/fit";
import { decodePolyline } from "@/lib/routes/polyline";
import type { RouteLeg } from "@/lib/routes/types";
import type { LatLng } from "@/lib/places/types";

const BROWSER_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "";
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? "DEMO_MAP_ID";
const FIT_PADDING_PX = 56;
const SINGLE_PLACE_ZOOM = 15;
const MAX_FIT_ZOOM = 16;
const RED = "#A8232F";
const INK = "#1C1A17";

interface PlaceMapProps {
  places: PlanPlace[];
  legs: RouteLeg[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Pointing at a pin lights up its step and card; null when the pointer leaves. */
  onPoint: (id: string | null) => void;
  /** Leg in focus, keyed by its destination place id. */
  activeLegTo: string | null;
  onSelectLeg: (toPlaceId: string) => void;
}

function MapUnavailable() {
  return (
    <div className="grid size-full place-items-center bg-paper p-6 text-center text-sm text-muted">
      <div>
        <MapPin size={28} strokeWidth={1.5} className="mx-auto mb-2 text-red" aria-hidden="true" />
        The map could not load right now. Every place still has its own Open in Google Maps link.
      </div>
    </div>
  );
}

/** A map failure must never take down the plan, so it is contained here. */
class MapErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("map failed", error instanceof Error ? error.message : error);
  }

  render() {
    return this.state.failed ? <MapUnavailable /> : this.props.children;
  }
}

/**
 * Opens the map as close as it can while the main stops and their route stay in view.
 * The frame is set again whenever the map box changes size (it can mount before the
 * layout has settled), until the visitor moves the map themselves. A focused leg has
 * its own frame, so this one waits while a leg is in focus.
 */
function FitBounds({ points, paused }: { points: LatLng[]; paused: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!map || paused || points.length === 0 || typeof google === "undefined") return;
    const box = map.getDiv();
    let touched = false;
    const fit = () => {
      if (touched || box.clientWidth === 0 || box.clientHeight === 0) return;
      if (points.length === 1) {
        map.setCenter(points[0]);
        map.setZoom(SINGLE_PLACE_ZOOM);
        return;
      }
      const bounds = new google.maps.LatLngBounds();
      for (const p of points) bounds.extend(p);
      // Padding shrinks on a small box, otherwise it would eat the whole map and zoom far out.
      const padding = Math.min(FIT_PADDING_PX, Math.floor(Math.min(box.clientWidth, box.clientHeight) / 6));
      // Stops that sit next to each other would otherwise open at street-door level.
      map.setOptions({ maxZoom: MAX_FIT_ZOOM });
      map.fitBounds(bounds, padding);
      google.maps.event.addListenerOnce(map, "idle", () => map.setOptions({ maxZoom: null }));
    };
    const markTouched = () => {
      touched = true;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    box.addEventListener("pointerdown", markTouched);
    box.addEventListener("wheel", markTouched, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("pointerdown", markTouched);
      box.removeEventListener("wheel", markTouched);
    };
  }, [map, points, paused]);
  return null;
}

interface DrawnSegment {
  key: string;
  path: LatLng[];
  walk: boolean;
  color: string;
  label: string | null;
  labelAt: LatLng;
  legTo: string;
}

/** Turns legs into drawable lines. Without a path we connect the two pins directly. */
function buildSegments(legs: RouteLeg[], coords: ReadonlyMap<string, LatLng>): DrawnSegment[] {
  return legs.flatMap((leg) => {
    const from = coords.get(leg.fromPlaceId);
    const to = coords.get(leg.toPlaceId);
    if (!from || !to) return [];
    const drawn = leg.segments
      .map((s, i) => {
        const path = s.paths.flatMap(decodePolyline);
        return {
          key: `${leg.fromPlaceId}-${leg.toPlaceId}-${i}`,
          path,
          walk: s.mode === "walk",
          color: s.mode === "walk" ? RED : s.color ?? INK,
          label: s.mode === "walk" ? (leg.mode === "transit" ? null : `${leg.minutes} min walk`) : segmentLabel(s),
          labelAt: path[Math.floor(path.length / 2)] ?? { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 },
          legTo: leg.toPlaceId,
        };
      })
      .filter((s) => s.path.length > 1);
    if (drawn.length > 0) return drawn;
    return [
      {
        key: `${leg.fromPlaceId}-${leg.toPlaceId}-direct`,
        path: [from, to],
        walk: true,
        color: RED,
        label: `${leg.minutes} min walk`,
        labelAt: { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 },
        legTo: leg.toPlaceId,
      },
    ];
  });
}

interface RouteLinesProps {
  segments: DrawnSegment[];
  activeLegTo: string | null;
  onSelectLeg: (toPlaceId: string) => void;
}

/** Clicking a line or its label focuses that leg; the others fade back. */
function RouteLines({ segments, activeLegTo, onSelectLeg }: RouteLinesProps) {
  const dot = typeof google !== "undefined" ? google.maps.SymbolPath.CIRCLE : null;
  return (
    <>
      {segments.map((s) => {
        const active = s.legTo === activeLegTo;
        const faded = activeLegTo !== null && !active;
        return s.walk && dot !== null ? (
          <Polyline
            key={s.key}
            path={s.path}
            strokeOpacity={0}
            clickable
            onClick={() => onSelectLeg(s.legTo)}
            icons={[{ icon: { path: dot, fillColor: RED, fillOpacity: faded ? 0.3 : 1, strokeWeight: 0, scale: active ? 4 : 2.6 }, offset: "0", repeat: active ? "10px" : "11px" }]}
            zIndex={active ? 8 : 2}
          />
        ) : (
          <Polyline
            key={s.key}
            path={s.path}
            clickable
            onClick={() => onSelectLeg(s.legTo)}
            strokeColor={s.color}
            strokeOpacity={faded ? 0.3 : 0.9}
            strokeWeight={active ? 8 : 5}
            zIndex={active ? 9 : 3}
          />
        );
      })}
      {segments
        .filter((s) => s.label)
        .map((s) => {
          const active = s.legTo === activeLegTo;
          return (
            <AdvancedMarker key={`${s.key}-label`} position={s.labelAt} zIndex={active ? 30 : 5} onClick={() => onSelectLeg(s.legTo)}>
              <span
                className={`pill pill-xs text-xs font-semibold shadow transition ${
                  active ? "scale-110 bg-red text-white" : activeLegTo ? "bg-white/70 text-muted" : "bg-white text-ink"
                }`}
              >
                {s.walk ? <Footprints strokeWidth={1.75} aria-hidden="true" /> : <TramFront strokeWidth={1.75} aria-hidden="true" />}
                <span>{s.label}</span>
              </span>
            </AdvancedMarker>
          );
        })}
    </>
  );
}

/** Zooms to the focused leg so the whole way is visible. */
function FocusLeg({ segments, activeLegTo }: { segments: DrawnSegment[]; activeLegTo: string | null }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !activeLegTo || typeof google === "undefined") return;
    const points = segments.filter((s) => s.legTo === activeLegTo).flatMap((s) => s.path);
    if (points.length < 2) return;
    const bounds = new google.maps.LatLngBounds();
    for (const p of points) bounds.extend(p);
    map.fitBounds(bounds, FIT_PADDING_PX + 24);
  }, [map, segments, activeLegTo]);
  return null;
}

function Pin({ place, active }: { place: PlanPlace; active: boolean }) {
  if (place.isMain) {
    return (
      <span
        className={`grid size-9 place-items-center rounded-full border-[2.5px] border-white text-sm font-semibold text-white shadow-lg transition-transform ${active ? "scale-125 bg-red-dark" : "bg-red"}`}
      >
        {place.pinLabel}
      </span>
    );
  }
  return (
    <span
      className={`grid h-6 min-w-6 place-items-center rounded-full border-2 border-red bg-white px-1 text-[10px] font-semibold text-red shadow transition-transform ${active ? "scale-125" : "opacity-90"}`}
    >
      {place.pinLabel}
    </span>
  );
}

function MapContent({ places, legs, activeId, onSelect, onPoint, activeLegTo, onSelectLeg }: PlaceMapProps) {
  const status = useApiLoadingStatus();
  // Markers are only created once tiles have loaded. With a rejected key the map
  // never loads tiles, and Google's marker code would otherwise throw on unmount.
  const [tilesReady, setTilesReady] = useState(false);
  const coords = useMemo(() => new globalThis.Map(places.map((p) => [p.id, { lat: p.lat, lng: p.lng }])), [places]);
  const segments = useMemo(() => (status === APILoadingStatus.LOADED ? buildSegments(legs, coords) : []), [legs, coords, status]);
  const framed = useMemo(() => fitPoints(places, segments.flatMap((s) => s.path)), [places, segments]);
  // A rejected key (wrong website list, billing off) or a failed script load.
  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) return <MapUnavailable />;

  const first = places[0];
  return (
    <Map
      mapId={MAP_ID}
      defaultCenter={{ lat: first.lat, lng: first.lng }}
      defaultZoom={14}
      gestureHandling="greedy"
      disableDefaultUI
      zoomControl
      className="size-full"
      onTilesLoaded={() => setTilesReady(true)}
    >
      <FitBounds points={framed} paused={activeLegTo !== null} />
      {tilesReady && <RouteLines segments={segments} activeLegTo={activeLegTo} onSelectLeg={onSelectLeg} />}
      <FocusLeg segments={segments} activeLegTo={activeLegTo} />
      {tilesReady && places.map((p) => (
        <AdvancedMarker
          key={p.id}
          position={{ lat: p.lat, lng: p.lng }}
          title={`${p.pinLabel}. ${p.name}${p.isMain ? "" : " (alternative)"}`}
          onClick={() => onSelect(p.id)}
          onMouseEnter={() => onPoint(p.id)}
          onMouseLeave={() => onPoint(null)}
          zIndex={p.id === activeId ? 20 : p.isMain ? 10 : 6}
        >
          <Pin place={p} active={p.id === activeId} />
        </AdvancedMarker>
      ))}
    </Map>
  );
}

export function mapsConfigured(): boolean {
  return BROWSER_KEY.length > 0;
}

/** Numbered pins match the cards; lines show how to get from one main stop to the next. */
export function PlaceMap(props: PlaceMapProps) {
  if (!mapsConfigured() || props.places.length === 0) return null;
  return (
    <MapErrorBoundary>
      <APIProvider apiKey={BROWSER_KEY} language="en">
        <MapContent {...props} />
      </APIProvider>
    </MapErrorBoundary>
  );
}

/** Legend: in the map card's heading on desktop, floating on the full-screen mobile map. */
export function MapLegend({ inline = false }: { inline?: boolean }) {
  const items = (
    <>
      <span className="flex items-center gap-1.5">
        <span className="grid size-4 place-items-center rounded-full bg-red text-[9px] font-semibold text-white">1</span> Main pick
      </span>
      <span className="flex items-center gap-1.5">
        <span className="grid h-4 min-w-4 place-items-center rounded-full border-2 border-red bg-white px-0.5 text-[8px] font-semibold text-red">1a</span> Alternative
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-4 border-t-[3px] border-dotted border-red" /> Walk
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-4 border-t-[3px] border-ink" /> Tram, bus, train
      </span>
    </>
  );
  if (inline) return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">{items}</div>;
  return <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex flex-col gap-1 rounded-card bg-white px-3 py-2 text-xs text-ink shadow">{items}</div>;
}
