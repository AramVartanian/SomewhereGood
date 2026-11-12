"use client";

import { useEffect } from "react";
import { AdvancedMarker, APIProvider, Map, useMap } from "@vis.gl/react-google-maps";
import type { PlanPlace } from "@/lib/plan/types";

const BROWSER_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY ?? "";
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? "DEMO_MAP_ID";
const FIT_PADDING_PX = 48;

interface PlaceMapProps {
  places: PlanPlace[];
  activeId: string | null;
  onSelect: (id: string) => void;
}

function FitBounds({ places }: { places: PlanPlace[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || places.length === 0 || typeof google === "undefined") return;
    if (places.length === 1) {
      map.setCenter({ lat: places[0].lat, lng: places[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const p of places) bounds.extend({ lat: p.lat, lng: p.lng });
    map.fitBounds(bounds, FIT_PADDING_PX);
  }, [map, places]);
  return null;
}

export function mapsConfigured(): boolean {
  return BROWSER_KEY.length > 0;
}

/** Numbered pins match the numbers on the cards and the timeline. */
export function PlaceMap({ places, activeId, onSelect }: PlaceMapProps) {
  if (!mapsConfigured() || places.length === 0) return null;
  const first = places[0];
  return (
    <APIProvider apiKey={BROWSER_KEY} language="en">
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
    </APIProvider>
  );
}
