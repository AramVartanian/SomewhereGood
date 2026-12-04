import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { runPlan, type ModelTurn, type PlannerDeps, type StoredSearch } from "@/lib/agent/loop";
import type { OpeningPeriod } from "@/lib/places/types";
import { planRequestSchema } from "@/lib/plan/request";
import type { PlanContext, PlanEvent } from "@/lib/plan/types";
import { place } from "./fixtures";

type Block = Record<string, unknown>;
type Message = Anthropic.Beta.Messages.BetaMessage;
type Messages = Parameters<ModelTurn>[0];

function message(content: Block[], stopReason = "tool_use"): Message {
  return { id: "msg", type: "message", role: "assistant", model: "test", content, stop_reason: stopReason, stop_sequence: null, usage: {} } as unknown as Message;
}
const toolUse = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });
const search = (id: string, query: string): Block => toolUse(id, "search_places", { query, near: null, priceLevels: null, openNow: null, maxResults: 5 });

/** Open Friday 18:00 to Saturday 02:00 only. */
const FRIDAY_NIGHT: OpeningPeriod[] = [{ open: { day: 5, hour: 18, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }];

const sushi = place("sushi", 47.3726, 8.5389, { name: "Sushi Ko", priceLevel: "PRICE_LEVEL_INEXPENSIVE" });
const bar = place("bar", 47.3745, 8.5402, { name: "Kronenhalle Bar", periods: FRIDAY_NIGHT });
/** About 17 minutes on foot from the sushi place. */
const farBar = place("far", 47.37, 8.552, { name: "Far Bar" });
const pricey = place("pricey", 47.3744, 8.5401, { name: "Pricey Bar", priceLevel: "PRICE_LEVEL_EXPENSIVE" });

function present(id: string, barRef: string, barTime: string, dinnerTime = "19:30"): Block {
  return toolUse(id, "present_plan", {
    reply: "Sushi first, then cocktails a short walk away.",
    followUps: [],
    plannedDay: "unspecified",
    title: "Sushi and cocktails",
    needs: ["Sushi", "Cocktails"],
    timeline: [
      { time: dinnerTime, placeId: "P1", label: "Dinner" },
      { time: barTime, placeId: barRef, label: "Drinks" },
    ],
    sections: [
      { heading: "Dinner", subtitle: "Calm start", places: [{ placeId: "P1", why: "Great fish", highlight: null }] },
      { heading: "Drinks", subtitle: "Classic", places: [{ placeId: barRef, why: "Art on the walls", highlight: null }] },
    ],
  });
}

/** Plays back scripted turns and keeps what the loop sent before each one. */
function scripted(turns: (Message | Error)[]): { model: ModelTurn; seen: Messages[] } {
  const seen: Messages[] = [];
  let call = 0;
  const model: ModelTurn = async (messages, hooks) => {
    seen.push([...messages]);
    const next = turns[call];
    call += 1;
    if (!next) throw new Error("script exhausted");
    if (next instanceof Error) throw next;
    for (const block of next.content) {
      if (block.type !== "tool_use") continue;
      hooks.onToolUseStart(block.name);
      hooks.onToolUseComplete(block);
    }
    return next;
  };
  return { model, seen };
}

function deps(modelTurn: ModelTurn, drinks = [bar]): PlannerDeps {
  return {
    modelTurn,
    search: vi.fn(async ({ query }) => (query.includes("sushi") ? [sushi] : drinks)),
    resolve: vi.fn(async (text: string) => ({ label: text, center: { lat: 47.3769, lng: 8.5417 }, radiusM: 4000 })),
    loadPrevious: vi.fn(async () => null),
    forecast: vi.fn(async () => []),
    // A Friday evening in Zurich.
    now: () => new Date("2026-11-13T17:00:00Z"),
    newId: () => "11111111-1111-4111-8111-111111111111",
  };
}

const request = (context: Partial<PlanContext> = {}) => planRequestSchema.parse({ request: "Sushi then cocktails for 3", location: "Zurich", context });
const signal = new AbortController().signal;
const SEARCHES = message([search("s1", "sushi restaurant"), search("s2", "cocktail bar")]);

/** Text of the content blocks the loop sent in its latest user message. */
function lastUserText(messages: Messages): string {
  const content = messages.at(-1)?.content;
  return Array.isArray(content) ? JSON.stringify(content) : String(content);
}

describe("runPlan distance hints", () => {
  it("tells the model the walking minutes between the places its searches found", async () => {
    // Arrange
    const { model, seen } = scripted([SEARCHES, message([present("p", "P2", "22:00")])]);

    // Act
    await runPlan(request(), () => {}, deps(model, [bar, farBar]), signal);

    // Assert: one text block after the tool results, each pair once.
    const content = seen[1].at(-1)?.content as unknown as Block[];
    expect(content.map((b) => b.type)).toEqual(["tool_result", "tool_result", "text"]);
    const hints = String(content[2].text);
    expect(hints).toContain("Walking minutes between the places found so far");
    expect(hints).toContain("P2: P1 4");
    expect(hints).toMatch(/P3: P1 17, P2 \d+/);
  });

  it("sends no hints on a turn without a search", async () => {
    const { model, seen } = scripted([message([toolUse("n", "note_needs", { needs: ["Sushi"] })]), SEARCHES, message([present("p", "P2", "22:00")])]);

    await runPlan(request(), () => {}, deps(model), signal);

    expect(lastUserText(seen[1])).not.toContain("Walking minutes");
  });
});

describe("runPlan plan review", () => {
  it("sends a stop that is closed at its planned time back once and shows the corrected plan", async () => {
    // Arrange: the bar opens at 18:00, the first plan puts it at 15:00.
    const { model, seen } = scripted([SEARCHES, message([present("p1", "P2", "15:00", "13:00")]), message([present("p2", "P2", "22:00")])]);
    const events: PlanEvent[] = [];

    // Act
    const result = await runPlan(request(), (e) => events.push(e), deps(model), signal);

    // Assert
    const feedback = lastUserText(seen[2]);
    expect(feedback).toContain('"is_error":true');
    expect(feedback).toContain("Kronenhalle Bar (P2) is closed at 15:00 on this Friday plan. It opens again at 18:00.");
    expect(result.plan.timeline.map((t) => t.time)).toEqual(["19:30", "22:00"]);
    expect(result.plan.sections[1].places[0].openAtPlannedTime).toBe(true);
    expect(events).toContainEqual({ type: "step", id: "fix", text: "Double-checking a stop that did not fit", status: "active" });
    expect(events).toContainEqual({ type: "step", id: "fix", text: "Double-checking a stop that did not fit", status: "done" });
    expect(events.at(-1)).toEqual({ type: "step", id: "build", text: "Putting the finishing touches on your plan", status: "done" });
  });

  it("asks only once: a second plan with the same problem is shown as it is", async () => {
    const { model, seen } = scripted([SEARCHES, message([present("p1", "P2", "15:00", "13:00")]), message([present("p2", "P2", "16:00", "13:00")])]);

    const result = await runPlan(request(), () => {}, deps(model), signal);

    expect(seen).toHaveLength(3);
    expect(result.plan.timeline[1].time).toBe("16:00");
    expect(result.plan.sections[1].places[0]).toMatchObject({ openAtPlannedTime: false, opensAt: "18:00" });
  });

  it("falls back to the first valid plan when the corrective turn brings no plan or fails", async () => {
    const first = message([present("p1", "P2", "15:00", "13:00")]);
    const textOnly = scripted([SEARCHES, first, message([{ type: "text", text: "It is fine." }], "end_turn")]);
    const failing = scripted([SEARCHES, first, new Error("network")]);

    const afterText = await runPlan(request(), () => {}, deps(textOnly.model), signal);
    const afterError = await runPlan(request(), () => {}, deps(failing.model), signal);

    expect(afterText.plan.timeline[1].time).toBe("15:00");
    expect(afterError.plan.timeline[1].time).toBe("15:00");
  });

  it("reads a time after midnight as the same night out, so an open bar is not sent back", async () => {
    // Arrange: dinner 23:45, bar 00:30; the bar is open Friday 18:00 to Saturday 02:00.
    const { model, seen } = scripted([SEARCHES, message([present("p", "P2", "00:30", "23:45")])]);

    // Act
    const result = await runPlan(request(), () => {}, deps(model), signal);

    // Assert
    expect(seen).toHaveLength(2);
    expect(result.plan.sections[1].places[0]).toMatchObject({ plannedTime: "00:30", openAtPlannedTime: true, openUntil: "02:00" });
  });

  it("sends back a first pick above the budget setting", async () => {
    const { model, seen } = scripted([SEARCHES, message([present("p1", "P2", "22:00")]), message([present("p2", "P3", "22:00")])]);

    const result = await runPlan(request({ budget: "30" }), () => {}, deps(model, [pricey, bar]), signal);

    expect(lastUserText(seen[2])).toContain("Pricey Bar (P2) is $$$, above the CHF 30 per person budget (up to $$).");
    expect(result.plan.sections[1].places[0].name).toBe("Kronenhalle Bar");
  });

  it("sends back stops that are too far apart for the stay central setting", async () => {
    const { model, seen } = scripted([SEARCHES, message([present("p1", "P3", "22:00")]), message([present("p2", "P2", "22:00")])]);

    const result = await runPlan(request({ distance: "10" }), () => {}, deps(model, [bar, farBar]), signal);

    expect(lastUserText(seen[2])).toContain("Sushi Ko (P1) to Far Bar (P3) is about 17 minutes on foot, too far for the stay central setting.");
    expect(result.plan.timeline[1].placeName).toBe("Kronenhalle Bar");
  });

  it("does not review distance or budget when the visitor set neither", async () => {
    const { model, seen } = scripted([SEARCHES, message([present("p1", "P2", "22:00")])]);

    const result = await runPlan(request(), () => {}, deps(model, [pricey, farBar]), signal);

    expect(seen).toHaveLength(2);
    expect(result.plan.sections[1].places[0].name).toBe("Pricey Bar");
  });
});

describe("runPlan review on refinements", () => {
  const PREVIOUS_ID = "22222222-2222-4222-8222-222222222222";
  const refine = (text: string, context: Partial<PlanContext> = {}) => planRequestSchema.parse({ request: text, location: "Zurich", context, previousSearchId: PREVIOUS_ID });

  /** A first plan (sushi at 19:30, Kronenhalle Bar at 22:00) stored the way the route stores it. */
  async function stored(firstRequest: string, extra: Partial<StoredSearch> = {}): Promise<StoredSearch> {
    const first = scripted([SEARCHES, message([present("p", "P2", "22:00")])]);
    const result = await runPlan(request(), () => {}, deps(first.model, [bar, farBar]), signal);
    return { request: firstRequest, location: "Zurich", plan: result.plan, places: [sushi, bar, farBar], ...extra };
  }

  function refineDeps(model: ModelTurn, previous: StoredSearch): PlannerDeps {
    return { ...deps(model, [bar, farBar]), loadPrevious: vi.fn(async () => previous) };
  }

  it("checks a refinement against a walking limit stated in the original request", async () => {
    // Arrange: the original asked for at most 5 minutes; the refinement only swaps the bar, to one 17 minutes away.
    const previous = await stored("sushi then cocktails, max 5 min walking between");
    const { model, seen } = scripted([message([present("p1", "P3", "22:00")]), message([present("p2", "P2", "22:00")])]);

    // Act
    const result = await runPlan(refine("swap the bar for another one"), () => {}, refineDeps(model, previous), signal);

    // Assert
    expect(lastUserText(seen[1])).toContain("Sushi Ko (P1) to Far Bar (P3) is about 17 minutes on foot, over the 5 minute walking limit the visitor asked for.");
    expect(result.plan.timeline[1].placeName).toBe("Kronenhalle Bar");
    expect(result.walkLimit).toEqual({ kind: "minutes", minutes: 5 });
  });

  it("uses the limit stored with the previous search and one stated in the new message", async () => {
    const storedLimit = await stored("sushi then cocktails", { walkLimit: { kind: "minutes", minutes: 5 } });
    const fromStored = scripted([message([present("p1", "P3", "22:00")]), message([present("p2", "P2", "22:00")])]);
    const fromMessage = scripted([message([present("p1", "P3", "22:00")]), message([present("p2", "P2", "22:00")])]);

    await runPlan(refine("swap the bar"), () => {}, refineDeps(fromStored.model, storedLimit), signal);
    await runPlan(refine("max 8 minutes walking please"), () => {}, refineDeps(fromMessage.model, await stored("sushi then cocktails")), signal);

    expect(fromStored.seen).toHaveLength(2);
    expect(lastUserText(fromMessage.seen[1])).toContain("over the 8 minute walking limit");
  });

  it("does not hold a refinement to a limit the new message withdraws", async () => {
    const previous = await stored("sushi then cocktails, max 5 min walking between");
    const { model, seen } = scripted([message([present("p1", "P3", "22:00")])]);

    const result = await runPlan(refine("walking is fine, swap the bar"), () => {}, refineDeps(model, previous), signal);

    expect(seen).toHaveLength(1);
    expect(result.walkLimit).toBeNull();
    expect(result.unmet).toEqual([]);
  });

  it("keeps what is still broken after the corrective turn, for the reply", async () => {
    const previous = await stored("sushi then cocktails, max 5 min walking between");
    const { model } = scripted([message([present("p1", "P3", "22:00")]), message([present("p2", "P3", "22:00")])]);

    const result = await runPlan(refine("swap the bar"), () => {}, refineDeps(model, previous), signal);

    expect(result.unmet).toEqual([{ kind: "walk", fromId: "sushi", fromName: "Sushi Ko", toId: "far", toName: "Far Bar", minutes: 17, limit: 5, source: "request" }]);
  });

  it("replaces the reply when a change was asked for and the plan stayed the same, and keeps it for a question", async () => {
    const previous = await stored("sushi then cocktails");
    const same = () => scripted([message([present("p", "P2", "22:00")])]);

    const changed = await runPlan(refine("less walking please"), () => {}, refineDeps(same().model, previous), signal);
    const asked = await runPlan(refine("which tram do I take?"), () => {}, refineDeps(same().model, previous), signal);

    expect(changed.plan.reply).toBe("I could not find a closer set of places that still fits, so the plan is the same. You could widen the area or drop a stop.");
    expect(asked.plan.reply).toBe("Sushi first, then cocktails a short walk away.");
  });
});
