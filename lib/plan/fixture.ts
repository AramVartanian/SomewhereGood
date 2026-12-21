import { nextDateFor } from "@/lib/booking/wish";
import { encodePolyline } from "@/lib/routes/polyline";
import { encodeEvent } from "@/lib/sse";
import { startRunKeeper, type RunKeeper } from "@/lib/plans/runKeeper";
import { locationQuery } from "./cities";
import { assertNotProduction, fixturePlaces, toFixtureRecord } from "./fixturePlaces";
import type { ValidPlanRequest } from "./request";
import { saveSearch } from "./store";
import { ERROR_MESSAGES, type Plan, type PlanEvent } from "./types";

/*
 * Test-only replay used by Playwright (PLAN_FIXTURES=1). It never runs on a
 * Vercel production deployment, so these sample places can never reach users.
 */

const STEP_DELAY_MS = 120;
/** "fixture:slow" in the request leaves time to stop the run or leave the page. */
const SLOW_STEP_DELAY_MS = 900;

function fixturePlan(req: ValidPlanRequest, searchId: string): Plan {
  const refined = Boolean(req.previousSearchId);
  const { dinner: plainDinner, dinnerAlt, rooftop, bar: firstBar } = fixturePlaces();
  // Google's own CHF range on the dinner; the rest only have a price level, so both price paths show.
  const dinner = { ...plainDinner, priceRange: { minChf: 40, maxChf: 70 } };
  const bar = refined ? rooftop : firstBar;
  return {
    searchId,
    request: req.request,
    location: locationQuery(req.location),
    title: refined ? "A cheaper take on your night" : "A classy sushi dinner and drinks",
    needs: ["Sushi", "Cocktails", "3 people"],
    reply: refined
      ? "Swapped the bar for a rooftop two minutes away, the rest stays as it was."
      : "Sushi at 19:30, then a four minute walk to proper cocktails.",
    followUps: refined ? [] : [{ question: "What music do you want later?", options: ["House/Techno", "Hip-hop", "Charts"] }],
    dayName: "Saturday",
    weather: { dayName: "Saturday", part: "evening", condition: "Light rain", kind: "rain", rainPercent: 60, minC: 4, maxC: 9 },
    legs: [
      {
        fromPlaceId: dinner.id,
        toPlaceId: bar.id,
        mode: "walk",
        minutes: 4,
        estimated: false,
        segments: [
          { mode: "walk", minutes: 4, paths: [encodePolyline([{ lat: dinner.lat, lng: dinner.lng }, { lat: 47.3736, lng: 8.5396 }, { lat: bar.lat, lng: bar.lng }])], line: null, color: null, fromStop: null, toStop: null, stops: null },
        ],
      },
    ],
    timeline: [
      { time: "19:30", label: "Dinner", placeId: dinner.id, placeName: dinner.name, number: 1, minutesFromPrevious: null },
      { time: "22:00", label: "Drinks", placeId: bar.id, placeName: bar.name, number: 2, minutesFromPrevious: 4 },
    ],
    sections: [
      { heading: "Japanese dinner", subtitle: "Dressy start", places: [dinner, dinnerAlt] },
      { heading: "Cocktails", subtitle: "Proper drinks", places: [bar] },
    ],
  };
}

function fixtureEvents(req: ValidPlanRequest): PlanEvent[] {
  if (req.request.includes("fixture:error")) {
    return [
      { type: "step", id: "understand", text: "Reading the vibe", status: "active" },
      { type: "error", code: "places_unavailable", message: ERROR_MESSAGES.places_unavailable },
      { type: "done" },
    ];
  }
  const searchId = crypto.randomUUID();
  return [
    { type: "step", id: "understand", text: "Reading the vibe", status: "active" },
    { type: "needs", needs: ["Sushi", "Cocktails", "3 people"] },
    { type: "step", id: "understand", text: "Cooking up the chicest girls' night in town", status: "done" },
    { type: "step", id: "search-1", text: "Sniping the nicest sushi counter in town", status: "active" },
    { type: "step", id: "search-1", text: "Sniping the nicest sushi counter in town", status: "done" },
    { type: "step", id: "compare", text: "Weighing up 2 spots on rating, price and distance", status: "done" },
    { type: "step", id: "build", text: "Putting the finishing touches on your plan", status: "active" },
    { type: "step", id: "build", text: "Putting the finishing touches on your plan", status: "done" },
    { type: "plan", plan: fixturePlan(req, searchId) },
    { type: "done" },
  ];
}

/** Saved like a real search, so sharing and Reserve find it. */
async function saveFixtureSearch(req: ValidPlanRequest, plan: Plan): Promise<void> {
  const places = Object.values(fixturePlaces()).map(toFixtureRecord);
  await saveSearch(plan.searchId, { request: req.request, location: req.location, plan, places });
}

async function finishPlan(req: ValidPlanRequest, plan: Plan, keeper: RunKeeper): Promise<PlanEvent> {
  const shown = { ...plan, date: nextDateFor(plan.dayName, new Date()), agent: keeper.agentRecord(Object.keys(fixturePlaces()).length) };
  await saveFixtureSearch(req, shown);
  return { type: "plan", plan: shown, saved: await keeper.finish(shown, null) };
}

const stopped: PlanEvent = { type: "error", code: "stopped", message: ERROR_MESSAGES.stopped };

/** Like a real run: it goes on when the visitor leaves, and ends early only when asked to stop. */
async function replay(req: ValidPlanRequest, keeper: RunKeeper, send: (event: PlanEvent) => void): Promise<void> {
  const delay = req.request.includes("fixture:slow") ? SLOW_STEP_DELAY_MS : STEP_DELAY_MS;
  for (const event of fixtureEvents(req)) {
    if (await keeper.isStopped()) {
      await keeper.fail("stopped");
      return send(stopped);
    }
    keeper.note(event);
    if (event.type === "error") await keeper.fail(event.code);
    send(event.type === "plan" ? await finishPlan(req, event.plan, keeper) : event);
    await new Promise((r) => setTimeout(r, delay));
  }
}

export function replayFixture(req: ValidPlanRequest): ReadableStream<Uint8Array> {
  assertNotProduction();
  const encoder = new TextEncoder();
  const keeper = startRunKeeper(req, req.runId ?? crypto.randomUUID());
  let isOpen = true;
  return new ReadableStream({
    start(controller) {
      const send = (event: PlanEvent) => {
        if (isOpen) controller.enqueue(encoder.encode(encodeEvent(event)));
      };
      void replay(req, keeper, send).finally(() => {
        if (isOpen) controller.close();
      });
    },
    cancel() {
      isOpen = false;
    },
  });
}
