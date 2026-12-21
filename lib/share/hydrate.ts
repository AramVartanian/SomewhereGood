import { walkingMinutes } from "@/lib/geo";
import { openFields, placeFacts } from "@/lib/places/planPlace";
import type { PlaceRecord } from "@/lib/places/types";
import { assignPins, dayOffsets } from "@/lib/agent/validate";
import { WEEKDAY_NAMES } from "@/lib/agent/tools";
import { localDay, weekdayName } from "@/lib/plan/request";
import type { Plan, PlanPlace, PlanSection, TimelineStop } from "@/lib/plan/types";
import type { SharePlace, ShareSection, ShareSkeleton, ShareStop } from "./types";

const DAYS_PER_WEEK = 7;

function jsDayOf(dayName: string, now: Date, timeZone?: string): number {
  const index = WEEKDAY_NAMES.findIndex((d) => d === dayName);
  return index >= 0 ? index : localDay(now, timeZone).jsDay;
}

function plannedDays(timeline: ShareStop[], jsDay: number): Map<string, { jsDay: number; time: string }> {
  const offsets = dayOffsets(timeline.map((t) => t.time));
  return new Map(timeline.map((t, i) => [t.placeId, { jsDay: (jsDay + offsets[i]) % DAYS_PER_WEEK, time: t.time }]));
}

function toPlanPlace(skeleton: SharePlace, record: PlaceRecord, jsDay: number, planned: { jsDay: number; time: string } | null): PlanPlace {
  return {
    ...placeFacts(record, jsDay),
    number: skeleton.number,
    pinLabel: skeleton.pinLabel,
    isMain: skeleton.isMain,
    why: skeleton.why,
    highlight: skeleton.highlight,
    plannedTime: skeleton.plannedTime,
    ...openFields(record, planned && skeleton.plannedTime ? planned : null),
  };
}

function buildSections(sections: ShareSection[], byId: ReadonlyMap<string, PlaceRecord>, jsDay: number, planned: ReturnType<typeof plannedDays>): PlanSection[] {
  return sections
    .map((section) => {
      const places = section.places.flatMap((p) => {
        const record = byId.get(p.id);
        return record ? [toPlanPlace(p, record, jsDay, planned.get(p.id) ?? null)] : [];
      });
      return { heading: section.heading, subtitle: section.subtitle, places };
    })
    .filter((s) => s.places.length > 0);
}

function buildTimeline(kept: ShareStop[], byId: ReadonlyMap<string, PlaceRecord>): TimelineStop[] {
  return kept.map((t, i) => {
    const record = byId.get(t.placeId) as PlaceRecord;
    const previous = i > 0 ? (byId.get(kept[i - 1].placeId) as PlaceRecord) : null;
    return {
      time: t.time,
      label: t.label,
      placeId: t.placeId,
      placeName: record.name,
      number: t.number,
      minutesFromPrevious: previous ? walkingMinutes(previous.location, record.location) : null,
    };
  });
}

/** Numbers what is left in order, by the same rule as a fresh plan; a missing main pick's first alternative takes its place. */
function renumber(sections: PlanSection[], timeline: TimelineStop[]): { sections: PlanSection[]; timeline: TimelineStop[] } {
  const pins = assignPins(sections, timeline);
  return {
    sections: sections.map((s) => ({ ...s, places: s.places.map((p) => ({ ...p, ...pins.get(p.id) })) })),
    timeline: timeline.map((t) => ({ ...t, number: pins.get(t.placeId)?.number ?? t.number })),
  };
}

/**
 * Fills a shared skeleton with Google's current content. Places Google no
 * longer returns are left out, with their timeline stops; empty sections go.
 * A shared plan has no request, chat, routes or forecast.
 */
export function hydrateShare(id: string, skeleton: ShareSkeleton, places: PlaceRecord[], now: Date): Plan {
  const byId = new Map(places.map((p) => [p.id, p]));
  const jsDay = jsDayOf(skeleton.dayName, now, skeleton.timeZone);
  const built = buildSections(skeleton.sections, byId, jsDay, plannedDays(skeleton.timeline, jsDay));
  const shown = new Set(built.flatMap((s) => s.places.map((p) => p.id)));
  const priced = skeleton.inChf === false ? built.map((s) => ({ ...s, places: s.places.map((p) => ({ ...p, inChf: false })) })) : built;
  const { sections, timeline } = renumber(priced, buildTimeline(skeleton.timeline.filter((t) => shown.has(t.placeId)), byId));
  return {
    searchId: id,
    request: "",
    location: skeleton.location,
    ...(skeleton.timeZone ? { timeZone: skeleton.timeZone } : {}),
    title: skeleton.title,
    needs: [],
    reply: "",
    followUps: [],
    dayName: weekdayName(jsDay),
    timeline,
    sections,
    legs: [],
    weather: null,
  };
}

/** Every place id a skeleton refers to, once each. */
export function skeletonPlaceIds(skeleton: ShareSkeleton): string[] {
  return [...new Set(skeleton.sections.flatMap((s) => s.places.map((p) => p.id)))];
}
