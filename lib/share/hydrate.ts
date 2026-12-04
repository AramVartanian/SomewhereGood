import { walkingMinutes } from "@/lib/geo";
import { openFields, placeFacts } from "@/lib/places/planPlace";
import type { PlaceRecord } from "@/lib/places/types";
import { dayOffsets } from "@/lib/agent/validate";
import { WEEKDAY_NAMES } from "@/lib/agent/tools";
import { localDay, weekdayName } from "@/lib/plan/request";
import type { Plan, PlanPlace, PlanSection, TimelineStop } from "@/lib/plan/types";
import type { SharePlace, ShareSection, ShareSkeleton, ShareStop } from "./types";

const DAYS_PER_WEEK = 7;

function jsDayOf(dayName: string, now: Date): number {
  const index = WEEKDAY_NAMES.findIndex((d) => d === dayName);
  return index >= 0 ? index : localDay(now).jsDay;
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

/** When the main pick is gone, the first alternative left takes its place and number. */
function withMain(places: PlanPlace[]): PlanPlace[] {
  if (places.length === 0 || places.some((p) => p.isMain)) return places;
  const [first, ...rest] = places;
  return [{ ...first, isMain: true, pinLabel: String(first.number) }, ...rest];
}

function buildSections(sections: ShareSection[], byId: ReadonlyMap<string, PlaceRecord>, jsDay: number, planned: ReturnType<typeof plannedDays>): PlanSection[] {
  return sections
    .map((section) => {
      const places = section.places.flatMap((p) => {
        const record = byId.get(p.id);
        return record ? [toPlanPlace(p, record, jsDay, planned.get(p.id) ?? null)] : [];
      });
      return { heading: section.heading, subtitle: section.subtitle, places: withMain(places) };
    })
    .filter((s) => s.places.length > 0);
}

function buildTimeline(timeline: ShareStop[], byId: ReadonlyMap<string, PlaceRecord>, shown: ReadonlySet<string>): TimelineStop[] {
  const kept = timeline.filter((t) => shown.has(t.placeId) && byId.has(t.placeId));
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

/**
 * Fills a shared skeleton with Google's current content. Places Google no
 * longer returns are left out, with their timeline stops; empty sections go.
 * A shared plan has no request, chat, routes or forecast.
 */
export function hydrateShare(id: string, skeleton: ShareSkeleton, places: PlaceRecord[], now: Date): Plan {
  const byId = new Map(places.map((p) => [p.id, p]));
  const jsDay = jsDayOf(skeleton.dayName, now);
  const sections = buildSections(skeleton.sections, byId, jsDay, plannedDays(skeleton.timeline, jsDay));
  const shown = new Set(sections.flatMap((s) => s.places.map((p) => p.id)));
  return {
    searchId: id,
    request: "",
    location: skeleton.location,
    title: skeleton.title,
    needs: [],
    reply: "",
    followUps: [],
    dayName: weekdayName(jsDay),
    timeline: buildTimeline(skeleton.timeline, byId, shown),
    sections,
    legs: [],
    weather: null,
  };
}

/** Every place id a skeleton refers to, once each. */
export function skeletonPlaceIds(skeleton: ShareSkeleton): string[] {
  return [...new Set(skeleton.sections.flatMap((s) => s.places.map((p) => p.id)))];
}
