"use client";

import { useSyncExternalStore } from "react";
import { placeLibrary, type PlaceEntry } from "@/lib/places/library";
import { planLibrary, type PlanEntry } from "@/lib/plans/library";

const NONE: readonly never[] = [];
const none = () => NONE;

/** This visitor's plans; empty while the server renders. */
export function usePlans(): readonly PlanEntry[] {
  return useSyncExternalStore(planLibrary.subscribe, planLibrary.read, none);
}

/** This visitor's hearted places; empty while the server renders. */
export function usePlaces(): readonly PlaceEntry[] {
  return useSyncExternalStore(placeLibrary.subscribe, placeLibrary.read, none);
}
