import { Fragment } from "react";
import { Bus, CableCar, Footprints, Ship, TrainFront, TramFront, type LucideIcon } from "lucide-react";
import { MAX_WALK_MINUTES } from "@/lib/geo";
import type { TimelineStop } from "@/lib/plan/types";
import { describeLeg } from "@/lib/routes/describe";
import type { RouteLeg, SegmentMode } from "@/lib/routes/types";
import { ReserveControl, type ReserveTarget } from "./Reserve";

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
  /** The place in focus on the map or the cards. */
  activeId: string | null;
  /** Pointing at a step lights up its pin; null when the pointer leaves. */
  onPoint: (placeId: string | null) => void;
  /** Goes to the place's card. */
  onOpen: (placeId: string) => void;
  /** What to reserve for a stop; null when the stop cannot be booked. */
  reserveFor?: (placeId: string) => ReserveTarget | null;
}

export function Timeline({ stops, legs, dayName, activeLegTo, onSelectLeg, activeId, onPoint, onOpen, reserveFor }: TimelineProps) {
  if (stops.length === 0) return null;
  const legTo = new Map(legs.map((l) => [l.toPlaceId, l]));
  return (
    <section className="mt-10" aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="t-heading">
        Your {dayName}, step by step
      </h2>
      <ol className="ml-2 mt-4 border-l-2 border-red-soft">
        {stops.map((stop) => (
          <Fragment key={stop.placeId}>
            {stop.minutesFromPrevious !== null && (
              <Transfer leg={legTo.get(stop.placeId)} minutes={stop.minutesFromPrevious} toPlaceId={stop.placeId} active={activeLegTo === stop.placeId} onSelect={onSelectLeg} />
            )}
            <Stop stop={stop} isActive={activeId === stop.placeId} onPoint={onPoint} onOpen={onOpen} reserve={reserveFor?.(stop.placeId) ?? null} />
          </Fragment>
        ))}
      </ol>
    </section>
  );
}

interface StopProps extends Pick<TimelineProps, "onPoint" | "onOpen"> {
  stop: TimelineStop;
  isActive: boolean;
  reserve: ReserveTarget | null;
}

function Stop({ stop, isActive, onPoint, onOpen, reserve }: StopProps) {
  return (
    <li className="relative py-1 pl-3" onMouseEnter={() => onPoint(stop.placeId)} onMouseLeave={() => onPoint(null)}>
      <span className={`absolute -left-[7px] top-5 size-3 rounded-full bg-red transition-transform ${isActive ? "scale-150" : ""}`} aria-hidden="true" />
      <div className={`flex flex-col rounded-control transition-colors sm:flex-row sm:items-center ${isActive ? "bg-red-soft/60" : ""}`}>
        <button
          type="button"
          onClick={() => onOpen(stop.placeId)}
          onFocus={() => onPoint(stop.placeId)}
          onBlur={() => onPoint(null)}
          className="group flex min-w-0 flex-1 items-start gap-4 rounded-control px-2 py-2 text-left"
        >
          <span className="min-w-[52px] flex-none whitespace-nowrap text-base font-semibold leading-6 tabular-nums text-red">{stop.time}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-6 text-ink underline-offset-4 group-hover:underline">
              {stop.number}. {stop.placeName}
            </span>
            <span className="text-sm text-muted">{stop.label}</span>
          </span>
        </button>
        {reserve && (
          <span className="flex-none pb-2 pl-[76px] pr-2 sm:py-2 sm:pl-0">
            <ReserveControl target={reserve} />
          </span>
        )}
      </div>
    </li>
  );
}
