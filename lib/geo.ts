import type { LatLng } from "@/lib/places/types";

const EARTH_RADIUS_M = 6_371_000;
/** Street routes are longer than the straight line. */
const ROUTE_FACTOR = 1.3;
const WALK_METRES_PER_MINUTE = 80;
/** Beyond this, walking is not a sensible suggestion. */
export const MAX_WALK_MINUTES = 25;

export function distanceMetres(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h)));
}

export function walkingMinutes(a: LatLng, b: LatLng): number {
  return Math.max(1, Math.round((distanceMetres(a, b) * ROUTE_FACTOR) / WALK_METRES_PER_MINUTE));
}
