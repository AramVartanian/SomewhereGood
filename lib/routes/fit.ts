import type { LatLng } from "@/lib/places/types";

interface FitPlace extends LatLng {
  isMain: boolean;
}

/**
 * Points the map should frame when it opens: the main stops and the route
 * between them. Alternatives are left out so a far one cannot zoom the map out.
 */
export function fitPoints(places: readonly FitPlace[], route: readonly LatLng[]): LatLng[] {
  const mains = places.filter((p) => p.isMain);
  const stops = mains.length > 0 ? mains : places;
  return [...stops.map(({ lat, lng }) => ({ lat, lng })), ...route.map(({ lat, lng }) => ({ lat, lng }))];
}
