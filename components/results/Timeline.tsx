import { Footprints, TramFront } from "lucide-react";
import { MAX_WALK_MINUTES } from "@/lib/geo";
import type { TimelineStop } from "@/lib/plan/types";

function Transfer({ minutes }: { minutes: number }) {
  const walkable = minutes <= MAX_WALK_MINUTES;
  const IconComponent = walkable ? Footprints : TramFront;
  return (
    <li className="flex items-center gap-2 py-1 pl-5 text-xs text-muted">
      <IconComponent size={13} strokeWidth={1.5} aria-hidden="true" />
      {walkable ? `${minutes} min walk` : "Take a tram or taxi"}
    </li>
  );
}

export function Timeline({ stops }: { stops: TimelineStop[] }) {
  if (stops.length === 0) return null;
  return (
    <section aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="mt-8 font-serif text-2xl text-red">
        Your plan, step by step
      </h2>
      <ol className="ml-2 mt-4 border-l-2 border-red-soft">
        {stops.map((stop) => (
          <Stop key={stop.placeId} stop={stop} />
        ))}
      </ol>
    </section>
  );
}

function Stop({ stop }: { stop: TimelineStop }) {
  return (
    <>
      {stop.walkMinutesFromPrevious !== null && <Transfer minutes={stop.walkMinutesFromPrevious} />}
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
