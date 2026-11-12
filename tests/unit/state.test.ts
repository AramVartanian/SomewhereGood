import { describe, expect, it } from "vitest";
import { INITIAL_STATE, newPlaceIds, planReducer, type PlanViewState } from "@/lib/plan/state";
import type { Plan } from "@/lib/plan/types";

const plan = (id: string, title: string): Plan => ({
  searchId: id,
  request: "r",
  location: "Zurich",
  title,
  needs: ["Sushi"],
  reply: "Sushi then drinks.",
  followUps: [],
  dayName: "Friday",
  legs: [],
  timeline: [],
  sections: [{ heading: "Dinner", subtitle: "", places: [] }],
});

describe("planReducer", () => {
  it("tracks steps by id and switches to results on a plan", () => {
    let s: PlanViewState = planReducer(INITIAL_STATE, { type: "start", userText: null });
    s = planReducer(s, { type: "event", event: { type: "step", id: "a", text: "Searching", status: "active" } });
    s = planReducer(s, { type: "event", event: { type: "step", id: "a", text: "Searching", status: "done" } });
    s = planReducer(s, { type: "event", event: { type: "needs", needs: ["Sushi", "3 people"] } });
    expect(s.steps).toEqual([{ id: "a", text: "Searching", status: "done" }]);
    expect(s.phase).toBe("thinking");

    s = planReducer(s, { type: "event", event: { type: "plan", plan: plan("1", "Night out") } });
    expect(s.phase).toBe("results");
    expect(s.sets).toHaveLength(1);
    expect(s.chat.at(-1)?.text).toBe("Sushi then drinks.");
  });

  it("keeps results visible when a refinement fails, and pages between sets", () => {
    let s = planReducer(INITIAL_STATE, { type: "event", event: { type: "plan", plan: plan("1", "First") } });
    s = planReducer(s, { type: "start", userText: "cheaper" });
    expect(s.refining).toBe(true);
    s = planReducer(s, { type: "event", event: { type: "error", code: "no_plan", message: "Could not" } });
    expect(s.phase).toBe("results");
    expect(s.chat.map((m) => m.role)).toEqual(["assistant", "user", "assistant"]);
    expect(s.chat.at(-1)?.isError).toBe(true);

    s = planReducer(s, { type: "start", userText: "closer" });
    s = planReducer(s, { type: "event", event: { type: "plan", plan: plan("2", "Second") } });
    expect(s.index).toBe(1);
    expect(planReducer(s, { type: "select", index: 0 }).index).toBe(0);
    expect(planReducer(s, { type: "select", index: 9 }).index).toBe(1);
  });

  it("shows an error screen when the first plan fails", () => {
    const s = planReducer(INITIAL_STATE, { type: "fail", code: "timeout", message: "Too slow" });
    expect(s.phase).toBe("error");
    expect(s.error).toEqual({ code: "timeout", message: "Too slow" });
    expect(planReducer(s, { type: "event", event: { type: "done" } })).toBe(s);
  });
});

describe("chat messages, feedback and new places", () => {
  const place = (id: string) => ({ id }) as Plan["sections"][number]["places"][number];
  const withPlaces = (id: string, ids: string[]): Plan => ({ ...plan(id, "T"), sections: [{ heading: "h", subtitle: "", places: ids.map(place) }] });

  it("uses the planner's reply, follow-ups and real transit routes", () => {
    const p: Plan = {
      ...plan("1", "Night"),
      reply: "Tram it there.",
      followUps: [{ question: "Music?", options: ["Techno", "Hip-hop"] }],
      legs: [
        { fromPlaceId: "a", toPlaceId: "b", mode: "walk", minutes: 4, estimated: false, segments: [] },
        {
          fromPlaceId: "b",
          toPlaceId: "c",
          mode: "transit",
          minutes: 12,
          estimated: false,
          segments: [{ mode: "tram", minutes: 9, paths: [], line: "7", color: null, fromStop: "A", toStop: "B", stops: 3 }],
        },
      ],
    };
    const s = planReducer(INITIAL_STATE, { type: "event", event: { type: "plan", plan: p } });
    expect(s.chat[0]).toMatchObject({ role: "assistant", text: "Tram it there.", followUps: p.followUps, routes: ["Tram 7 from A to B · 12 min"] });
  });

  it("records helpful feedback on assistant messages only", () => {
    let s = planReducer(INITIAL_STATE, { type: "event", event: { type: "plan", plan: plan("1", "T") } });
    s = planReducer(s, { type: "start", userText: "cheaper" });
    s = planReducer(s, { type: "feedback", messageIndex: 0, value: "yes" });
    s = planReducer(s, { type: "feedback", messageIndex: 1, value: "no" });
    expect(s.chat.map((m) => m.feedback)).toEqual(["yes", undefined]);
  });

  it("marks places that are new compared to the previous version", () => {
    let s = planReducer(INITIAL_STATE, { type: "event", event: { type: "plan", plan: withPlaces("1", ["a", "b"]) } });
    expect(newPlaceIds(s).size).toBe(0);
    s = planReducer(s, { type: "event", event: { type: "plan", plan: withPlaces("2", ["a", "c"]) } });
    expect([...newPlaceIds(s)]).toEqual(["c"]);
  });
});
