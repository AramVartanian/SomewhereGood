import Anthropic from "@anthropic-ai/sdk";
import { ModelApiError } from "@/lib/ai/errors";
import { describe, expect, it, vi } from "vitest";
import { PlanFailure, runPlan, type ModelTurn, type PlannerDeps, type StoredSearch } from "@/lib/agent/loop";
import { PlacesError, type PlaceRecord } from "@/lib/places/types";
import { planRequestSchema } from "@/lib/plan/request";
import type { PlanEvent } from "@/lib/plan/types";
import { place } from "./fixtures";

type Block = Record<string, unknown>;
type Message = Anthropic.Beta.Messages.BetaMessage;

function message(content: Block[], stopReason = "tool_use"): Message {
  return { id: "msg", type: "message", role: "assistant", model: "test", content, stop_reason: stopReason, stop_sequence: null, usage: {} } as unknown as Message;
}
const toolUse = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });

const sushi = place("sushi", 47.3726, 8.5389, { name: "Sushi Ko" });
const bar = place("bar", 47.3745, 8.5402, { name: "Kronenhalle Bar" });

const PRESENT = {
  reply: "Sushi first, then cocktails a short walk away.",
  followUps: [{ question: "What vibe for drinks?", options: ["Classic", "Rooftop"] }],
  plannedDay: null,
  title: "Sushi and cocktails",
  needs: ["Sushi", "Cocktails"],
  timeline: [
    { time: "19:30", placeId: "sushi", label: "Dinner" },
    { time: "22:00", placeId: "bar", label: "Drinks" },
  ],
  sections: [
    { heading: "Dinner", subtitle: "Calm start", places: [{ placeId: "sushi", why: "Great fish", highlight: "Great fish" }] },
    { heading: "Drinks", subtitle: "Classic", places: [{ placeId: "bar", why: "Art on the walls", highlight: null }] },
  ],
};

/** Plays back a scripted conversation, firing the hooks like the real stream does. */
function scripted(turns: Message[]): ModelTurn {
  let call = 0;
  return async (_messages, hooks) => {
    const next = turns[call];
    call += 1;
    if (!next) throw new Error("script exhausted");
    for (const block of next.content) {
      if (block.type === "tool_use") {
        hooks.onToolUseStart(block.name);
        hooks.onToolUseComplete(block);
      }
    }
    return next;
  };
}

function deps(modelTurn: ModelTurn, overrides: Partial<PlannerDeps> = {}): PlannerDeps {
  return {
    modelTurn,
    search: vi.fn(async ({ query }) => (query.includes("sushi") ? [sushi] : [bar])),
    resolve: vi.fn(async (text: string) => ({ label: text, center: { lat: 47.3769, lng: 8.5417 }, radiusM: 4000 })),
    loadPrevious: vi.fn(async () => null),
    forecast: vi.fn(async () => []),
    now: () => new Date("2026-11-13T17:00:00Z"),
    newId: () => "11111111-1111-4111-8111-111111111111",
    ...overrides,
  };
}

const request = planRequestSchema.parse({ request: "Sushi then cocktails for 3", location: "Zurich" });
const signal = new AbortController().signal;

function collect(): { events: PlanEvent[]; emit: (e: PlanEvent) => void } {
  const events: PlanEvent[] = [];
  return { events, emit: (e) => events.push(e) };
}

describe("runPlan", () => {
  it("streams real steps and returns a validated plan", async () => {
    const model = scripted([
      message([toolUse("t1", "note_needs", { needs: ["Sushi", "Cocktails", "3 people"] })]),
      message([
        toolUse("t2", "search_places", { query: "sushi restaurant", near: null, priceLevels: null, openNow: null, maxResults: 5 }),
        toolUse("t3", "search_places", { query: "cocktail bar", near: "Bahnhofstrasse", priceLevels: ["EXPENSIVE"], openNow: null, maxResults: 5 }),
      ]),
      message([toolUse("t4", "present_plan", PRESENT)]),
    ]);
    const d = deps(model);
    const { events, emit } = collect();

    const result = await runPlan(request, emit, d, signal);

    expect(result.plan.sections.map((s) => s.places[0].name)).toEqual(["Sushi Ko", "Kronenhalle Bar"]);
    expect(result.toolCalls).toBe(4);
    expect(events).toContainEqual({ type: "needs", needs: ["Sushi", "Cocktails", "3 people"] });
    const stepTexts = events.filter((e) => e.type === "step").map((e) => (e as { text: string }).text);
    expect(stepTexts[0]).toBe("Reading the vibe");
    expect(stepTexts).toContain("Scouting Google Maps for sushi restaurant");
    expect(stepTexts).toContain("Scouting Google Maps for cocktail bar near Bahnhofstrasse");
    expect(stepTexts).toContain("Weighing up 2 spots on rating, price and distance");
    expect(stepTexts.at(-1)).toBe("Putting the finishing touches on your plan");
    expect(d.search).toHaveBeenCalledWith(expect.objectContaining({ priceLevels: ["PRICE_LEVEL_EXPENSIVE"], radiusM: 1500 }));
  });

  it("checks the weather as a real step, tells the model and attaches the plan day's forecast", async () => {
    // Arrange: one forecast day per weekday, so whichever day the plan lands on is covered.
    const week = Array.from({ length: 7 }, (_, jsDay) => ({
      date: `2026-11-${String(15 + jsDay).padStart(2, "0")}`,
      jsDay,
      day: { condition: `Light rain ${jsDay}`, kind: "rain" as const, rainPercent: 60 },
      evening: { condition: `Cloudy ${jsDay}`, kind: "cloudy" as const, rainPercent: 10 },
      minC: 3,
      maxC: 8,
    }));
    let firstMessage = "";
    const inner = scripted([message([toolUse("t2", "search_places", { query: "sushi restaurant", near: null, priceLevels: null, openNow: null, maxResults: 5 })]), message([toolUse("t4", "present_plan", PRESENT)])]);
    const model: ModelTurn = async (messages, hooks, s) => {
      if (!firstMessage) firstMessage = String(messages[0].content);
      return inner(messages, hooks, s);
    };
    const { events, emit } = collect();

    // Act
    const result = await runPlan(request, emit, deps(model, { forecast: vi.fn(async () => week) }), signal);

    // Assert
    expect(events).toContainEqual({ type: "step", id: "weather", text: "Checking if you need an umbrella", status: "done" });
    expect(firstMessage).toContain("Weather forecast from Google for the coming days:");
    expect(firstMessage).toContain("daytime Light rain 0 (60% chance of rain)");
    expect(result.plan.weather).toMatchObject({ dayName: result.plan.dayName, kind: expect.any(String), minC: 3, maxC: 8 });
  });

  it("plans without weather when the forecast fails", async () => {
    // Arrange
    const model = scripted([message([toolUse("t2", "search_places", { query: "sushi restaurant", near: null, priceLevels: null, openNow: null, maxResults: 5 })]), message([toolUse("t4", "present_plan", PRESENT)])]);
    const { events, emit } = collect();

    // Act
    const result = await runPlan(request, emit, deps(model, { forecast: vi.fn(async () => Promise.reject(new Error("503"))) }), signal);

    // Assert
    expect(result.plan.weather).toBeNull();
    expect(events).toContainEqual({ type: "step", id: "weather", text: "No forecast right now, planning without it", status: "done" });
  });

  it("shows the model's playful lines for the vibe and each real search", async () => {
    // Arrange
    const model = scripted([
      message([toolUse("t1", "note_needs", { needs: ["Sushi", "Cocktails"], vibe: "Cooking up the chicest girls' night in town" })]),
      message([toolUse("t2", "search_places", { query: "sushi restaurant", near: null, priceLevels: null, openNow: null, maxResults: 5, status: "Sniping the nicest sushi counter \u2014 obviously" })]),
      message([toolUse("t4", "present_plan", PRESENT)]),
    ]);
    const { events, emit } = collect();

    // Act
    await runPlan(request, emit, deps(model), signal);

    // Assert
    const done = events.filter((e) => e.type === "step" && e.status === "done").map((e) => (e as { id: string; text: string }));
    expect(done.filter((e) => e.id === "understand").at(-1)?.text).toBe("Cooking up the chicest girls' night in town");
    expect(done.find((e) => e.id === "search-t2")?.text).toBe("Sniping the nicest sushi counter, obviously");
  });

  it("shows the model short refs and maps them back to real Google ids", async () => {
    let seen = "";
    let call = 0;
    const model: ModelTurn = async (messages) => {
      call += 1;
      if (call === 1) {
        return message([toolUse("s", "search_places", { query: "sushi and bars", near: null, priceLevels: null, openNow: null, maxResults: 5 })]);
      }
      const last = messages.at(-1)?.content;
      seen = Array.isArray(last) ? JSON.stringify(last) : "";
      return message([
        toolUse("p", "present_plan", {
          ...PRESENT,
          timeline: [{ time: "19:30", placeId: "p1", label: "Dinner" }],
          sections: [{ heading: "Dinner", subtitle: "", places: [{ placeId: "P1", why: "x", highlight: null }, { placeId: "P9", why: "y", highlight: null }] }],
        }),
      ]);
    };
    const both = vi.fn(async () => [sushi, bar]);
    const result = await runPlan(request, () => {}, deps(model, { search: both }), signal);

    expect(seen).toContain('\\"id\\":\\"P1\\"');
    expect(seen).not.toContain('\\"id\\":\\"sushi\\"');
    expect(result.plan.sections[0].places.map((p) => p.id)).toEqual(["sushi"]);
    expect(result.plan.timeline[0].placeId).toBe("sushi");
    expect(result.droppedIds).toEqual(["P9"]);
  });

  it("rejects a model that answers without using tools", async () => {
    const model = scripted([message([{ type: "text", text: "Try Sushi Ko on Rennweg." }], "end_turn"), message([{ type: "text", text: "Really." }], "end_turn")]);
    await expect(runPlan(request, () => {}, deps(model), signal)).rejects.toMatchObject({ code: "no_plan" });
  });

  it("rejects a plan made only of invented place ids", async () => {
    const invented = { ...PRESENT, timeline: [], sections: [{ heading: "Dinner", subtitle: "", places: [{ placeId: "Sushi Ko Zurich", why: "x", highlight: null }] }] };
    const turns = Array.from({ length: 6 }, (_, i) => message([toolUse(`p${i}`, "present_plan", invented)]));
    await expect(runPlan(request, () => {}, deps(scripted(turns)), signal)).rejects.toMatchObject({ code: "no_valid_places" });
  });

  it("gives the model a second chance after an invented id", async () => {
    const invented = { ...PRESENT, sections: [{ heading: "Dinner", subtitle: "", places: [{ placeId: "made-up", why: "x", highlight: null }] }] };
    const model = scripted([
      message([toolUse("s", "search_places", { query: "sushi", near: null, priceLevels: null, openNow: null, maxResults: 3 })]),
      message([toolUse("p1", "present_plan", invented)]),
      message([toolUse("p2", "present_plan", { ...PRESENT, timeline: [], sections: [PRESENT.sections[0]] })]),
    ]);
    const result = await runPlan(request, () => {}, deps(model), signal);
    expect(result.plan.sections[0].places[0].id).toBe("sushi");
  });

  it("caps searches and reports Places outages", async () => {
    const search = (n: number) => toolUse(`s${n}`, "search_places", { query: `sushi ${n}`, near: null, priceLevels: null, openNow: null, maxResults: 3 });
    const model = scripted([message(Array.from({ length: 7 }, (_, i) => search(i))), message([], "end_turn"), message([], "end_turn")]);
    const failing = vi.fn(async () => {
      throw new PlacesError("down", 503);
    });
    await expect(runPlan(request, () => {}, deps(model, { search: failing }), signal)).rejects.toMatchObject({ code: "places_unavailable" });
    expect(failing).toHaveBeenCalledTimes(6);
  });

  it("maps an unknown location and API errors to clear codes", async () => {
    const notFound = vi.fn(async () => {
      throw new PlacesError("not found", 404);
    });
    await expect(runPlan(request, () => {}, deps(scripted([]), { resolve: notFound }), signal)).rejects.toMatchObject({ code: "location_not_found" });

    const overloaded: ModelTurn = async () => {
      throw new Anthropic.APIError(529, undefined, "overloaded", new Headers());
    };
    await expect(runPlan(request, () => {}, deps(overloaded), signal)).rejects.toMatchObject({ code: "ai_unavailable" });
  });

  it("maps a Nebius API error to ai_unavailable and an aborted fetch to timeout", async () => {
    const nebiusDown: ModelTurn = async () => {
      throw new ModelApiError("Nebius API error 402", 402);
    };
    await expect(runPlan(request, () => {}, deps(nebiusDown), signal)).rejects.toMatchObject({ code: "ai_unavailable" });

    const aborted: ModelTurn = async () => {
      throw new DOMException("aborted", "AbortError");
    };
    await expect(runPlan(request, () => {}, deps(aborted), signal)).rejects.toMatchObject({ code: "timeout" });
  });

  it("stops on a refusal", async () => {
    const model = scripted([message([], "refusal")]);
    const error = await runPlan(request, () => {}, deps(model), signal).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PlanFailure);
  });

  it("reuses previous places and keeps pinned ones on refine", async () => {
    const previous: StoredSearch = {
      request: "Sushi then cocktails",
      location: "Zurich",
      plan: { searchId: "old", request: "x", location: "Zurich", title: "Old", needs: [], reply: "", followUps: [], dayName: "Friday", legs: [], timeline: [], sections: [{ heading: "Dinner", subtitle: "", places: [] }] },
      places: [sushi, bar] as PlaceRecord[],
    };
    const model = scripted([message([toolUse("p", "present_plan", { ...PRESENT, timeline: [], sections: [PRESENT.sections[1]] })])]);
    const refine = planRequestSchema.parse({
      request: "swap dinner for something cheaper",
      location: "Zurich",
      previousSearchId: "22222222-2222-4222-8222-222222222222",
      pinnedPlaceIds: ["sushi"],
    });
    const result = await runPlan(refine, () => {}, deps(model, { loadPrevious: vi.fn(async () => previous) }), signal);
    expect(result.plan.sections[0].places.map((p) => p.id)).toEqual(["bar", "sushi"]);
  });
});
