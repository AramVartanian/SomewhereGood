import { Bus, CableCar, Footprints, Ship, TrainFront, TramFront, type LucideIcon } from "lucide-react";
import { MAX_WALK_MINUTES } from "@/lib/geo";
import type { TimelineStop } from "@/lib/plan/types";
import { describeLeg } from "@/lib/routes/describe";
import type { RouteLeg, SegmentMode } from "@/lib/routes/types";
import { PlacePanel, StopReserveButton, type ReserveTarget } from "./ReserveControls";

const MODE_ICON: Record<SegmentMode, LucideIcon> = {
  walk: Footprints,
  tram: TramFront,
  bus: Bus,
  train: TrainFront,
  boat: Ship,
  cable: CableCar,
  transit: TramFront,
};

function legIcon(leg: RouteLeg): LucideIcon {
  const ride = leg.segments.find((s) => s.mode !== "walk");
  return ride ? MODE_ICON[ride.mode] : Footprints;
}

interface TransferProps {
  leg: RouteLeg | undefined;
  minutes: number;
  toPlaceId: string;
  active: boolean;
  onSelect: (toPlaceId: string) => void;
}

/** A leg between two stops; tapping it shows the way on the map. */
function Transfer({ leg, minutes, toPlaceId, active, onSelect }: TransferProps) {
  const IconComponent = leg ? legIcon(leg) : minutes <= MAX_WALK_MINUTES ? Footprints : TramFront;
  const text = leg ? describeLeg(leg) : minutes <= MAX_WALK_MINUTES ? `${minutes} min walk` : "Take a tram or taxi";
  return (
    <li id={`leg-${toPlaceId}`} className="py-1 pl-3">
      <button
        type="button"
        onClick={() => onSelect(toPlaceId)}
        aria-pressed={active}
        className={`group flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-sm transition ${
          active ? "bg-red-soft font-semibold text-red" : "text-muted hover:bg-paper hover:text-ink"
        }`}
      >
        <span className={`grid size-6 flex-none place-items-center rounded-full ${active ? "bg-red text-white" : "bg-red-soft text-red"}`}>
          <IconComponent size={13} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <span className="flex-1">{text}</span>
        <span className={`text-xs ${active ? "text-red" : "text-muted opacity-0 group-hover:opacity-100"}`}>{active ? "On the map" : "Show on map"}</span>
      </button>
    </li>
  );
}

interface TimelineProps {
  stops: TimelineStop[];
  legs: RouteLeg[];
  dayName: string;
  activeLegTo: string | null;
  onSelectLeg: (toPlaceId: string) => void;
  /** What to reserve for a stop; null when the stop cannot be booked. */
  reserveFor?: (placeId: string) => ReserveTarget | null;
}

export function Timeline({ stops, legs, dayName, activeLegTo, onSelectLeg, reserveFor }: TimelineProps) {
  if (stops.length === 0) return null;
  const legTo = new Map(legs.map((l) => [l.toPlaceId, l]));
  return (
    <section className="mt-10" aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="t-heading">
        Your {dayName}, step by step
      </h2>
      <ol className="ml-2 mt-4 border-l-2 border-red-soft">
        {stops.map((stop) => (
          <Stop key={stop.placeId} stop={stop} leg={legTo.get(stop.placeId)} active={activeLegTo === stop.placeId} onSelectLeg={onSelectLeg} reserve={reserveFor?.(stop.placeId) ?? null} />
        ))}
      </ol>
    </section>
  );
}

interface StopProps {
  stop: TimelineStop;
  leg: RouteLeg | undefined;
  active: boolean;
  onSelectLeg: (toPlaceId: string) => void;
  reserve: ReserveTarget | null;
}

function Stop({ stop, leg, active, onSelectLeg, reserve }: StopProps) {
  return (
    <>
      {stop.minutesFromPrevious !== null && <Transfer leg={leg} minutes={stop.minutesFromPrevious} toPlaceId={stop.placeId} active={active} onSelect={onSelectLeg} />}
      <li className="relative py-2.5 pl-5">
        <span className="absolute -left-[7px] top-4 size-3 rounded-full bg-red" aria-hidden="true" />
        <div className="flex items-start gap-4">
          <span className="min-w-[52px] flex-none whitespace-nowrap text-base font-semibold leading-6 tabular-nums text-red">{stop.time}</span>
          <div className="min-w-0 flex-1">
            <span className="block font-semibold leading-6 text-ink">
              {stop.number}. {stop.placeName}
            </span>
            <span className="text-sm text-muted">{stop.label}</span>
          </div>
          {reserve && (
            <span className="flex-none self-center">
              <StopReserveButton target={reserve} />
            </span>
          )}
        </div>
        {reserve && <PlacePanel target={reserve} />}
      </li>
    </>
  );
}
