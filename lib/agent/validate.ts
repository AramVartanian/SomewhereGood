import { walkingMinutes } from "@/lib/geo";
import { hoursForDay, priceLabel } from "@/lib/places/mapping";
import type { PlaceRecord } from "@/lib/places/types";
import type { Plan, PlanPlace, PlanSection, TimelineStop } from "@/lib/plan/types";

/** What the model sends to present_plan, after schema validation. */
export interface RawPlanInput {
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
  plannedJsDay: number;
  searchId: string;
  request: string;
  location: string;
}

export class NoValidPlacesError extends Error {
  constructor(readonly droppedIds: string[]) {
    super(`No valid places in plan (dropped ${droppedIds.length})`);
    this.name = "NoValidPlacesError";
  }
}

const PINNED_WHY = "You pinned this one, so we kept it.";

export function stripEmDashes(text: string): string {
  return text.replace(/\s*—\s*/g, ", ");
}

function hydrate(record: PlaceRecord, why: string, highlight: string | null, plannedJsDay: number): Omit<PlanPlace, "number"> {
  const cleanWhy = stripEmDashes(why.trim());
  const cleanHighlight = highlight ? stripEmDashes(highlight.trim()) : null;
  return {
    id: record.id,
    name: record.name,
    address: record.address,
    lat: record.location.lat,
    lng: record.location.lng,
    rating: record.rating,
    ratingCount: record.ratingCount,
    price: priceLabel(record.priceLevel),
    category: record.category,
    hoursOnPlannedDay: hoursForDay(record.weekdayHours, plannedJsDay),
    googleMapsUri: record.googleMapsUri,
    websiteUri: record.websiteUri,
    photo: record.photo,
    why: cleanWhy,
    highlight: cleanHighlight && cleanWhy.includes(cleanHighlight) ? cleanHighlight : null,
  };
}

type DraftSection = Omit<PlanSection, "places"> & { places: Omit<PlanPlace, "number">[] };

function buildSections(input: RawPlanInput, ctx: ValidateContext, dropped: string[]): DraftSection[] {
  const seen = new Set<string>();
  const sections = input.sections.map((section) => {
    const places = section.places.flatMap((p) => {
      const record = ctx.allowed.get(p.placeId);
      if (!record) {
        dropped.push(p.placeId);
        return [];
      }
      if (seen.has(record.id)) return [];
      seen.add(record.id);
      return [hydrate(record, p.why, p.highlight, ctx.plannedJsDay)];
    });
    return { heading: stripEmDashes(section.heading.trim()), subtitle: stripEmDashes(section.subtitle.trim()), places };
  });

  const missingPinned = ctx.pinnedPlaceIds.filter((id) => ctx.allowed.has(id) && !seen.has(id));
  const nonEmpty = sections.filter((s) => s.places.length > 0);
  if (missingPinned.length === 0 || nonEmpty.length === 0) return nonEmpty;

  const pinned = missingPinned.map((id) => hydrate(ctx.allowed.get(id) as PlaceRecord, PINNED_WHY, null, ctx.plannedJsDay));
  const [first, ...rest] = nonEmpty;
  return [{ ...first, places: [...first.places, ...pinned] }, ...rest];
}

function buildTimeline(input: RawPlanInput, ctx: ValidateContext, sectionIds: Set<string>, dropped: string[]) {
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
      label: stripEmDashes(stop.label.trim()),
      placeId: record.id,
      placeName: record.name,
      walkMinutesFromPrevious: prev ? walkingMinutes(prev.location, record.location) : null,
    };
  });
}

/** Pins follow the timeline first, then the remaining places in section order. */
function assignNumbers(sections: DraftSection[], timeline: Omit<TimelineStop, "number">[]) {
  const numbers = new Map<string, number>();
  const order = [...timeline.map((t) => t.placeId), ...sections.flatMap((s) => s.places.map((p) => p.id))];
  for (const id of order) if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
  return numbers;
}

/**
 * Turns the model's plan into what the UI renders. Only places present in
 * `ctx.allowed` survive, and all place facts come from those records.
 */
export function validatePlan(input: RawPlanInput, ctx: ValidateContext): { plan: Plan; droppedIds: string[] } {
  const dropped: string[] = [];
  const sections = buildSections(input, ctx, dropped);
  if (sections.length === 0) throw new NoValidPlacesError(dropped);

  const sectionIds = new Set(sections.flatMap((s) => s.places.map((p) => p.id)));
  const timeline = buildTimeline(input, ctx, sectionIds, dropped);
  const numbers = assignNumbers(sections, timeline);

  const plan: Plan = {
    searchId: ctx.searchId,
    request: ctx.request,
    location: ctx.location,
    title: stripEmDashes(input.title.trim()),
    needs: input.needs.map((n) => stripEmDashes(n.trim())).filter(Boolean),
    timeline: timeline.map((t) => ({ ...t, number: numbers.get(t.placeId) as number })),
    sections: sections.map((s) => ({ ...s, places: s.places.map((p) => ({ ...p, number: numbers.get(p.id) as number })) })),
  };
  return { plan, droppedIds: dropped };
}
