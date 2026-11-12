"use client";

import { Component, useEffect, type ReactNode } from "react";
import { AdvancedMarker, APILoadingStatus, APIProvider, Map, useApiLoadingStatus, useMap } from "@vis.gl/react-google-maps";
import { MapPin } from "lucide-react";
import type { PlanPlace } from "@/lib/plan/types";

const BROWSER_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "";
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? "DEMO_MAP_ID";
const FIT_PADDING_PX = 48;
const SINGLE_PLACE_ZOOM = 15;

interface PlaceMapProps {
  places: PlanPlace[];
  activeId: string | null;
  onSelect: (id: string) => void;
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

function FitBounds({ places }: { places: PlanPlace[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || places.length === 0 || typeof google === "undefined") return;
    if (places.length === 1) {
      map.setCenter({ lat: places[0].lat, lng: places[0].lng });
      map.setZoom(SINGLE_PLACE_ZOOM);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const p of places) bounds.extend({ lat: p.lat, lng: p.lng });
    map.fitBounds(bounds, FIT_PADDING_PX);
  }, [map, places]);
  return null;
}

function MapContent({ places, activeId, onSelect }: PlaceMapProps) {
  const status = useApiLoadingStatus();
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
    >
      <FitBounds places={places} />
      {places.map((p) => (
        <AdvancedMarker key={p.id} position={{ lat: p.lat, lng: p.lng }} title={p.name} onClick={() => onSelect(p.id)} zIndex={p.id === activeId ? 10 : 1}>
          <span
            className={`grid size-8 place-items-center rounded-full border-2 border-white text-sm font-semibold text-white shadow-md transition-transform ${
              p.id === activeId ? "scale-125 bg-red-dark" : "bg-red"
            }`}
          >
            {p.number}
          </span>
        </AdvancedMarker>
      ))}
    </Map>
  );
}

export function mapsConfigured(): boolean {
  return BROWSER_KEY.length > 0;
}

/** Numbered pins match the numbers on the cards and the timeline. */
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
