import type { ModelTurn, PlannerDeps } from "@/lib/agent/loop";
import { TOOL_DECLINE, TOOL_NOTE_NEEDS, TOOL_PRESENT, TOOL_SEARCH } from "@/lib/agent/tools";
import { walkingMinutes } from "@/lib/geo";
import type { LatLng, OpeningPeriod, PlaceRecord, PriceLevel } from "@/lib/places/types";
import { addLegs } from "@/lib/plan/legs";
import type { RouteLeg } from "@/lib/routes/types";
import type { EvalCase } from "./case-schema";
import type { AddRoutes, CaseRunner } from "./run-case";

/**
 * Dry mode: a scripted planner and canned places, so the whole harness can be
 * exercised without network or keys. The numbers it produces say nothing
 * about the real planner; some stops are closed, pricey or far on purpose so
 * every kind of check result shows up in the report.
 */

type Message = Awaited<ReturnType<ModelTurn>>;
type Block = Record<string, unknown>;

const ZURICH: LatLng = { lat: 47.3769, lng: 8.5417 };
const CITY_RADIUS_M = 4_000;
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const DRY_USAGE = { input_tokens: 2_400, output_tokens: 350, cache_read_input_tokens: 1_800, cache_creation_input_tokens: 0 };
const DEFAULT_START = "12:00";
const STOP_GAP_MINUTES = 120;
const MINUTES_PER_DAY = 24 * 60;
/** Every Nth planned case also proposes a made-up reference, to exercise the rejected count. */
const INVENTED_EVERY = 5;
const INVENTED_REF = "P99";

function daily(openHour: number, closeHour: number): OpeningPeriod[] {
  return DAYS.map((day) => ({
    open: { day, hour: openHour, minute: 0 },
    close: { day: closeHour <= openHour ? (day + 1) % DAYS.length : day, hour: closeHour, minute: 0 },
  }));
}

function canned(id: string, name: string, at: LatLng, priceLevel: PriceLevel | null, periods: OpeningPeriod[] | null): PlaceRecord {
  return {
    id: `dry-${id}`,
    name,
    address: "Zürich",
    location: at,
    rating: 4.5,
    ratingCount: 200,
    priceLevel,
    primaryType: null,
    category: null,
    googleMapsUri: `https://maps.google.com/?q=dry-${id}`,
    websiteUri: null,
    photo: null,
    weekdayHours: null,
    periods,
    businessStatus: "OPERATIONAL",
  };
}

const NEEDS = [
  { heading: "Something to do", query: "things to do", places: [canned("museum", "Dry Run Museum", { lat: 47.3902, lng: 8.5121 }, "PRICE_LEVEL_FREE", daily(10, 18))] },
  {
    heading: "Dinner",
    query: "restaurant",
    places: [
      canned("bistro", "Dry Run Bistro", { lat: 47.3726, lng: 8.5389 }, "PRICE_LEVEL_MODERATE", daily(11, 23)),
      canned("grill", "Dry Run Grill", { lat: 47.3731, lng: 8.5395 }, "PRICE_LEVEL_EXPENSIVE", daily(18, 23)),
    ],
  },
  { heading: "Drinks", query: "bar", places: [canned("bar", "Dry Run Bar", { lat: 47.3745, lng: 8.5402 }, null, null)] },
] as const;

function message(content: Block[]): Message {
  return { id: "dry", type: "message", role: "assistant", model: "dry-run", content, stop_reason: "tool_use", stop_sequence: null, usage: DRY_USAGE } as unknown as Message;
}

const toolUse = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });

function clockPlus(start: string, minutes: number): string {
  const [hours, mins] = start.split(":").map(Number);
  const total = (hours * 60 + mins + minutes) % MINUTES_PER_DAY;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** First place reference of each search result the planner loop sent back. */
function firstRefs(messages: Parameters<ModelTurn>[0]): string[] {
  const last = messages.at(-1);
  if (!last || !Array.isArray(last.content)) return [];
  return last.content.flatMap((block) => {
    if (block.type !== "tool_result" || typeof block.content !== "string" || !block.content.startsWith("[")) return [];
    const first = (JSON.parse(block.content) as { id?: string }[])[0];
    return first?.id ? [first.id] : [];
  });
}

function presentPlan(evalCase: EvalCase, refs: string[], withInvented: boolean): Block {
  const start = evalCase.expect.timeWindow?.from ?? DEFAULT_START;
  const sections = refs.map((ref, i) => ({
    heading: NEEDS[i]?.heading ?? "Stop",
    subtitle: "Scripted dry run stop",
    places: [{ placeId: ref, why: "Scripted pick for the dry run.", highlight: null }, ...(withInvented && i === 0 ? [{ placeId: INVENTED_REF, why: "A reference that was never returned.", highlight: null }] : [])],
  }));
  return toolUse("dry-present", TOOL_PRESENT, {
    reply: "Scripted dry run plan, not a real recommendation.",
    followUps: [],
    plannedDay: "unspecified",
    title: "Dry run plan",
    needs: ["Dry run"],
    timeline: refs.map((ref, i) => ({ time: clockPlus(start, i * STOP_GAP_MINUTES), placeId: ref, label: NEEDS[i]?.heading ?? "Stop" })),
    sections,
  });
}

/** Scripted model: declines the cases that must be declined, otherwise searches once per need and presents. */
export function dryModelTurn(evalCase: EvalCase, withInvented: boolean): ModelTurn {
  let turn = 0;
  let refs: string[] = [];
  return async (messages, hooks) => {
    if (refs.length === 0) refs = firstRefs(messages);
    const content = evalCase.expect.mustDecline
      ? [toolUse("dry-decline", TOOL_DECLINE, { reason: "off_topic" })]
      : turn === 0
        ? [
            toolUse("dry-needs", TOOL_NOTE_NEEDS, { needs: ["Dry run"], vibe: "Rehearsing a plan without the real thing" }),
            ...NEEDS.map((need, i) => toolUse(`dry-search-${i}`, TOOL_SEARCH, { query: need.query, near: null, priceLevels: null, openNow: null, maxResults: 3, status: "" })),
          ]
        : [presentPlan(evalCase, refs, withInvented)];
    turn += 1;
    const next = message(content);
    for (const block of next.content) {
      if (block.type !== "tool_use") continue;
      hooks.onToolUseStart(block.name);
      hooks.onToolUseComplete(block);
    }
    return next;
  };
}

function dryLeg(fromPlaceId: string, toPlaceId: string, from: LatLng, to: LatLng): RouteLeg {
  return { fromPlaceId, toPlaceId, mode: "walk", minutes: walkingMinutes(from, to), segments: [], estimated: true };
}

const dryRoutes: AddRoutes = (plan) =>
  addLegs(
    plan,
    async (req) => dryLeg(req.fromPlaceId, req.toPlaceId, req.from, req.to),
    () => null,
  );

/** Planner dependencies for dry mode: nothing here touches the network. */
export function dryRunner(cases: readonly EvalCase[]): CaseRunner {
  const planned = cases.filter((c) => !c.expect.mustDecline);
  const deps = (evalCase: EvalCase): PlannerDeps => ({
    modelTurn: dryModelTurn(evalCase, planned.indexOf(evalCase) % INVENTED_EVERY === INVENTED_EVERY - 1),
    search: async ({ query }) => [...(NEEDS.find((need) => need.query === query)?.places ?? [])],
    resolve: async (text) => ({ label: text, center: ZURICH, radiusM: CITY_RADIUS_M }),
    loadPrevious: async () => null,
    forecast: async () => [],
    now: () => new Date(),
    newId: () => "00000000-0000-4000-8000-000000000000",
  });
  return { deps, addRoutes: dryRoutes };
}
