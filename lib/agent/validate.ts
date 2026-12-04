import { walkingMinutes } from "@/lib/geo";
import { hoursForDay, openWindowAt, priceLabel, priceLevelNumber } from "@/lib/places/mapping";
import type { PlaceRecord } from "@/lib/places/types";
import type { FollowUp, Plan, PlanPlace, PlanSection, TimelineStop } from "@/lib/plan/types";
import { cleanText, leaksInternals } from "./guard";
import { WEEKDAY_NAMES } from "./tools";

/** What the model sends to present_plan, after schema validation. */
export interface RawPlanInput {
  reply?: string;
  followUps?: FollowUp[];
  plannedDay?: (typeof WEEKDAY_NAMES)[number] | null;
  title: string;
  needs: string[];
  timeline: { time: string; placeId: string; label: string }[];
  sections: {
    heading: string;
    subtitle: string;
    places: { placeId: string; why: string; highlight: string | null }[];
  }[];
}

export interface ValidateContext {
  /** Every place Google returned for this request (plus the previous set on refine). */
  allowed: ReadonlyMap<string, PlaceRecord>;
  pinnedPlaceIds: string[];
  /** Fallback day (from the When filter) when the model does not name one. */
  plannedJsDay: number;
  searchId: string;
  request: string;
  location: string;
  /** Highest Google price level the visitor's budget setting allows; null or missing means no limit. */
  maxPriceLevel?: number | null;
}

export class NoValidPlacesError extends Error {
  constructor(readonly droppedIds: string[]) {
    super(`No valid places in plan (dropped ${droppedIds.length})`);
    this.name = "NoValidPlacesError";
  }
}

const PINNED_WHY = "You pinned this one, so we kept it.";
const FALLBACK_REPLY = "Here is a plan with real places from Google Maps.";
const FALLBACK_TITLE = "Your plan";

/** Cleaned text, or the fallback when it ends up empty or talks about the planner's setup. */
function safeText(text: string, fallback: string): string {
  const clean = cleanText(text);
  return clean && !leaksInternals(clean) ? clean : fallback;
}

export { stripEmDashes } from "./guard";

type DraftPlace = Omit<PlanPlace, "number" | "pinLabel" | "isMain" | "plannedTime" | "openAtPlannedTime" | "openUntil" | "opensAt"> & { record: PlaceRecord };
type DraftSection = Omit<PlanSection, "places"> & { places: DraftPlace[] };
type DraftStop = Omit<TimelineStop, "number">;

function hydrate(record: PlaceRecord, why: string, highlight: string | null, jsDay: number): DraftPlace {
  const cleanWhy = cleanText(why.trim());
  const cleanHighlight = highlight ? cleanText(highlight.trim()) : null;
  return {
    record,
    id: record.id,
    name: record.name,
    address: record.address,
    lat: record.location.lat,
    lng: record.location.lng,
    rating: record.rating,
    ratingCount: record.ratingCount,
    price: priceLabel(record.priceLevel),
    priceRange: record.priceRange ?? null,
    category: record.category,
    hoursOnPlannedDay: hoursForDay(record.weekdayHours, jsDay),
    googleMapsUri: record.googleMapsUri,
    websiteUri: record.websiteUri,
    photo: record.photo,
    why: cleanWhy,
    highlight: cleanHighlight && cleanWhy.includes(cleanHighlight) ? cleanHighlight : null,
  };
}

/**
 * An alternative priced above the visitor's budget setting is left out. The
 * first pick of a section, timeline stops and pinned places always stay; a
 * first pick over budget is handled by the plan review instead.
 */
function overBudgetAlternative(record: PlaceRecord, index: number, input: RawPlanInput, ctx: ValidateContext): boolean {
  const level = priceLevelNumber(record.priceLevel);
  if (index === 0 || level === null || ctx.maxPriceLevel === null || ctx.maxPriceLevel === undefined) return false;
  if (ctx.pinnedPlaceIds.includes(record.id) || input.timeline.some((t) => t.placeId === record.id)) return false;
  return level > ctx.maxPriceLevel;
}

function buildSections(input: RawPlanInput, ctx: ValidateContext, jsDay: number, dropped: string[]): DraftSection[] {
  const seen = new Set<string>();
  const sections = input.sections.map((section) => {
    const found = section.places.flatMap((p) => {
      const record = ctx.allowed.get(p.placeId);
      if (!record) {
        dropped.push(p.placeId);
        return [];
      }
      if (seen.has(record.id)) return [];
      seen.add(record.id);
      return [{ record, why: p.why, highlight: p.highlight }];
    });
    const kept = found.filter((p, index) => !overBudgetAlternative(p.record, index, input, ctx));
    const places = kept.map((p) => hydrate(p.record, p.why, p.highlight, jsDay));
    return { heading: cleanText(section.heading.trim()), subtitle: cleanText(section.subtitle.trim()), places };
  });

  const missingPinned = ctx.pinnedPlaceIds.filter((id) => ctx.allowed.has(id) && !seen.has(id));
  const nonEmpty = sections.filter((s) => s.places.length > 0);
  if (missingPinned.length === 0 || nonEmpty.length === 0) return nonEmpty;

  const pinned = missingPinned.map((id) => hydrate(ctx.allowed.get(id) as PlaceRecord, PINNED_WHY, null, jsDay));
  const [first, ...rest] = nonEmpty;
  return [{ ...first, places: [...first.places, ...pinned] }, ...rest];
}

function buildTimeline(input: RawPlanInput, ctx: ValidateContext, sectionIds: Set<string>, dropped: string[]): DraftStop[] {
  const stops = input.timeline.filter((stop) => {
    if (ctx.allowed.has(stop.placeId) && sectionIds.has(stop.placeId)) return true;
    if (!ctx.allowed.has(stop.placeId) && !dropped.includes(stop.placeId)) dropped.push(stop.placeId);
    return false;
  });
  return stops.map((stop, i) => {
    const record = ctx.allowed.get(stop.placeId) as PlaceRecord;
    const prev = i > 0 ? (ctx.allowed.get(stops[i - 1].placeId) as PlaceRecord) : null;
    return {
      time: stop.time.trim(),
      label: cleanText(stop.label.trim()),
      placeId: record.id,
      placeName: record.name,
      minutesFromPrevious: prev ? walkingMinutes(prev.location, record.location) : null,
    };
  });
}

/** A place on the timeline is its section's main pick, so it moves to the front. */
function promoteTimelinePlaces(sections: DraftSection[], timelineIds: Set<string>): DraftSection[] {
  return sections.map((s) => {
    const index = s.places.findIndex((p) => timelineIds.has(p.id));
    if (index <= 0) return s;
    return { ...s, places: [s.places[index], ...s.places.slice(0, index), ...s.places.slice(index + 1)] };
  });
}

/** Main picks are numbered 1..n in timeline order, then section order; alternatives get 2a, 2b. */
function assignPins(sections: DraftSection[], timeline: DraftStop[]): Map<string, { number: number; pinLabel: string; isMain: boolean }> {
  const mainIds = sections.map((s) => s.places[0].id);
  const order = [...timeline.map((t) => t.placeId).filter((id) => mainIds.includes(id)), ...mainIds];
  const mainNumber = new Map<string, number>();
  for (const id of order) if (!mainNumber.has(id)) mainNumber.set(id, mainNumber.size + 1);

  const pins = new Map<string, { number: number; pinLabel: string; isMain: boolean }>();
  for (const s of sections) {
    const n = mainNumber.get(s.places[0].id) as number;
    s.places.forEach((p, i) => {
      pins.set(p.id, { number: n, pinLabel: i === 0 ? String(n) : `${n}${String.fromCharCode(96 + i)}`, isMain: i === 0 });
    });
  }
  return pins;
}

const TIMELINE_CLOCK = /^(\d{1,2}):(\d{2})$/;
const DAYS_PER_WEEK = 7;

/**
 * Days after the planned day for each timeline stop. A time earlier than the
 * stop before it means the evening ran past midnight: 00:30 after 23:45 is
 * the next calendar day, so its opening hours are read there.
 */
export function dayOffsets(times: readonly string[]): number[] {
  let offset = 0;
  let previous: number | null = null;
  return times.map((time) => {
    const match = TIMELINE_CLOCK.exec(time.trim());
    if (!match) return offset;
    const minutes = Number(match[1]) * 60 + Number(match[2]);
    if (previous !== null && minutes < previous) offset += 1;
    previous = minutes;
    return offset;
  });
}

function resolveDay(input: RawPlanInput, fallbackJsDay: number): number {
  const index = input.plannedDay ? WEEKDAY_NAMES.indexOf(input.plannedDay) : -1;
  return index >= 0 ? index : fallbackJsDay;
}

/**
 * Turns the model's plan into what the UI renders. Only places present in
 * `ctx.allowed` survive, and all place facts come from those records.
 */
export function validatePlan(input: RawPlanInput, ctx: ValidateContext): { plan: Plan; droppedIds: string[] } {
  const dropped: string[] = [];
  const jsDay = resolveDay(input, ctx.plannedJsDay);
  const built = buildSections(input, ctx, jsDay, dropped);
  if (built.length === 0) throw new NoValidPlacesError(dropped);

  const sectionIds = new Set(built.flatMap((s) => s.places.map((p) => p.id)));
  const timeline = buildTimeline(input, ctx, sectionIds, dropped);
  const sections = promoteTimelinePlaces(built, new Set(timeline.map((t) => t.placeId)));
  const pins = assignPins(sections, timeline);
  const offsets = dayOffsets(timeline.map((t) => t.time));
  const timeById = new Map(timeline.map((t, i) => [t.placeId, { time: t.time, jsDay: (jsDay + offsets[i]) % DAYS_PER_WEEK }]));

  const plan: Plan = {
    searchId: ctx.searchId,
    request: ctx.request,
    location: ctx.location,
    title: safeText(input.title, FALLBACK_TITLE),
    needs: input.needs.map((n) => cleanText(n.trim())).filter(Boolean),
    reply: safeText(input.reply ?? "", FALLBACK_REPLY),
    followUps: (input.followUps ?? []).map((f) => ({ question: cleanText(f.question), options: f.options.map(cleanText).filter(Boolean) })),
    dayName: WEEKDAY_NAMES[jsDay],
    legs: [],
    timeline: timeline.map((t) => ({ ...t, number: pins.get(t.placeId)?.number as number })),
    sections: sections.map((s) => ({
      ...s,
      places: s.places.map(({ record, ...p }) => {
        const planned = timeById.get(p.id) ?? null;
        const plannedTime = planned?.time ?? null;
        const window = planned ? openWindowAt(record.periods, planned.jsDay, planned.time) : null;
        return {
          ...p,
          ...(pins.get(p.id) as { number: number; pinLabel: string; isMain: boolean }),
          plannedTime,
          openAtPlannedTime: window?.open ?? null,
          openUntil: window?.until ?? null,
          opensAt: window?.opensAt ?? null,
        };
      }),
    })),
  };
  return { plan, droppedIds: dropped };
}
