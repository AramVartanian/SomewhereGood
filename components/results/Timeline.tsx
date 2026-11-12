import { Bus, CableCar, Footprints, Ship, TrainFront, TramFront, type LucideIcon } from "lucide-react";
import { MAX_WALK_MINUTES } from "@/lib/geo";
import type { TimelineStop } from "@/lib/plan/types";
import { describeLeg } from "@/lib/routes/describe";
import type { RouteLeg, SegmentMode } from "@/lib/routes/types";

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

function Transfer({ leg, minutes }: { leg: RouteLeg | undefined; minutes: number }) {
  const IconComponent = leg ? legIcon(leg) : minutes <= MAX_WALK_MINUTES ? Footprints : TramFront;
  const text = leg ? describeLeg(leg) : minutes <= MAX_WALK_MINUTES ? `${minutes} min walk` : "Take a tram or taxi";
  return (
    <li className="flex items-center gap-2 py-1.5 pl-5 text-[13px] text-muted">
      <span className="grid size-6 flex-none place-items-center rounded-full bg-red-soft text-red">
        <IconComponent size={13} strokeWidth={1.75} aria-hidden="true" />
      </span>
      {text}
    </li>
  );
}

export function Timeline({ stops, legs, dayName }: { stops: TimelineStop[]; legs: RouteLeg[]; dayName: string }) {
  if (stops.length === 0) return null;
  const legTo = new Map(legs.map((l) => [l.toPlaceId, l]));
  return (
    <section aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="mt-8 font-serif text-2xl text-red">
        Your {dayName}, step by step
      </h2>
      <ol className="ml-2 mt-4 border-l-2 border-red-soft">
        {stops.map((stop) => (
          <Stop key={stop.placeId} stop={stop} leg={legTo.get(stop.placeId)} />
        ))}
      </ol>
    </section>
  );
}

function Stop({ stop, leg }: { stop: TimelineStop; leg: RouteLeg | undefined }) {
  return (
    <>
      {stop.minutesFromPrevious !== null && <Transfer leg={leg} minutes={stop.minutesFromPrevious} />}
      <li className="relative flex gap-4 py-2.5 pl-5">
        <span className="absolute -left-[7px] top-4 size-3 rounded-full bg-red" aria-hidden="true" />
        <span className="min-w-[62px] font-serif text-xl text-red">{stop.time}</span>
        <div>
          <b className="block">
            {stop.number}. {stop.placeName}
          </b>
          <span className="text-sm text-muted">{stop.label}</span>
        </div>
      </li>
    </>
  );
}
