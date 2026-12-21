/** Shared with the client: no server imports. */

export type SegmentMode = "walk" | "tram" | "bus" | "train" | "boat" | "cable" | "transit";

export interface RouteSegment {
  mode: SegmentMode;
  minutes: number;
  /** Encoded polylines (Google format); several when walking steps were merged. */
  paths: string[];
  /** Short line name, e.g. "7" or "S10", for transit segments. */
  line: string | null;
  /** Line colour from the operator, e.g. "#e2001a". */
  color: string | null;
  fromStop: string | null;
  toStop: string | null;
  stops: number | null;
}

export interface RouteLeg {
  fromPlaceId: string;
  toPlaceId: string;
  /** "walk" when the whole leg is on foot. */
  mode: "walk" | "transit";
  minutes: number;
  segments: RouteSegment[];
  /** True when routing failed and minutes come from the straight-line estimate. */
  estimated: boolean;
}
