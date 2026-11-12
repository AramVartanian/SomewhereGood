import type { RouteLeg, RouteSegment, SegmentMode } from "./types";

const MODE_NAME: Record<SegmentMode, string> = {
  walk: "Walk",
  tram: "Tram",
  bus: "Bus",
  train: "Train",
  boat: "Boat",
  cable: "Cable car",
  transit: "Transit",
};

export function segmentLabel(s: RouteSegment): string {
  if (s.mode === "walk") return `${s.minutes} min walk`;
  return `${MODE_NAME[s.mode]}${s.line ? ` ${s.line}` : ""} · ${s.minutes} min`;
}

/** One line for the timeline: "8 min walk" or "Tram 7 from A to B · 9 min, then 3 min walk". */
export function describeLeg(leg: RouteLeg): string {
  if (leg.mode === "walk") return `${leg.minutes} min walk${leg.estimated ? " (approx.)" : ""}`;
  const rides = leg.segments.filter((s) => s.mode !== "walk");
  const first = rides[0];
  const ride = first
    ? `${MODE_NAME[first.mode]}${first.line ? ` ${first.line}` : ""}${first.fromStop && first.toStop ? ` from ${first.fromStop} to ${first.toStop}` : ""}`
    : "Public transport";
  const changes = rides.length > 1 ? `, ${rides.length - 1} change${rides.length > 2 ? "s" : ""}` : "";
  const lastWalk = leg.segments.at(-1)?.mode === "walk" ? leg.segments.at(-1)?.minutes ?? 0 : 0;
  const tail = lastWalk > 1 ? `, then ${lastWalk} min walk` : "";
  return `${ride} · ${leg.minutes} min${changes}${tail}`;
}

/** Short chip text for cards: "Tram 7 · 12 min" or "6 min walk". */
export function legChip(leg: RouteLeg): string {
  if (leg.mode === "walk") return `${leg.minutes} min walk`;
  const ride = leg.segments.find((s) => s.mode !== "walk");
  return ride ? `${MODE_NAME[ride.mode]}${ride.line ? ` ${ride.line}` : ""} · ${leg.minutes} min` : `${leg.minutes} min`;
}
