import { describe, expect, it, vi } from "vitest";
import { planReducer, INITIAL_STATE } from "@/lib/plan/state";
import { deletePlan, fetchPlan, pdfFileName, savePrefs, stopRun, type FetchedPlan } from "@/lib/plans/client";
import { followRun } from "@/lib/plans/follow";
import { NO_PREFS, type OpenedPlan, type PlanRun } from "@/lib/plans/types";
import { hasNews, viewOf } from "@/lib/plans/view";
import { EMPTY_CONTEXT } from "@/lib/plan/url";
import { samplePlan } from "./share-fixtures";

const ID = "11111111-1111-4111-8111-111111111111";
const running: PlanRun = { runId: "r", status: "running", startedAt: 0, asked: null, steps: [{ id: "a", text: "Searching", status: "active" }] };

function opened(ids: string[], over: Partial<OpenedPlan> = {}): OpenedPlan {
  return {
    ok: true,
    request: "Sushi",
    ownWords: true,
    location: "zurich",
    context: EMPTY_CONTEXT,
    prefs: NO_PREFS,
    run: null,
    versions: ids.map((searchId, i) => ({
      searchId,
      title: `Version ${searchId}`,
      dayName: "Saturday",
      asked: i === 0 ? null : "Make it cheaper",
      reply: `Reply ${searchId}`,
      followUps: [],
      plan: i === ids.length - 1 ? { ...samplePlan(), searchId, legs: [] } : null,
    })),
    ...over,
  };
}

describe("talking to the server", () => {
  it("tells no connection from a missing plan and from a broken answer", async () => {
    const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
    expect(await fetchPlan(ID, undefined, undefined, vi.fn(async () => Promise.reject(new TypeError("offline"))))).toEqual({ ok: false, reason: "offline" });
    expect(await fetchPlan(ID, undefined, undefined, answer({ ok: false, reason: "missing" }, 404))).toEqual({ ok: false, reason: "missing" });
    expect(await fetchPlan(ID, undefined, undefined, answer({ hello: 1 }))).toEqual({ ok: false, reason: "unavailable" });
    expect((await fetchPlan(ID, "s1", undefined, answer(opened(["s1"])))).ok).toBe(true);
  });

  it("reports whether saving, deleting and stopping worked", async () => {
    const ok = vi.fn(async () => new Response("{}"));
    expect(await savePrefs(ID, { kept: true }, ok)).toBe(true);
    expect(await deletePlan(ID, vi.fn(async () => new Response("{}", { status: 500 })))).toBe(false);
    expect(await stopRun(ID, vi.fn(async () => Promise.reject(new Error("x"))))).toBe(false);
  });

  it("names the file after the plan", () => {
    expect(pdfFileName("Güggeli & Cocktails: a night")).toBe("guggeli-cocktails-a-night.pdf");
    expect(pdfFileName("寿司")).toBe("plan.pdf");
  });
});

describe("the page's view of a kept plan", () => {
  it("opens the newest version, rebuilds the chat and keeps versions it already has", () => {
    const known = { ...samplePlan(), searchId: "s1", title: "In full" };
    const view = viewOf(opened(["s1", "s2"]), [known]);
    expect(view.index).toBe(1);
    expect(view.sets[0]).toBe(known);
    expect(view.chat.map((m) => m.text)).toEqual([known.reply, "Make it cheaper", samplePlan().reply]);
    expect(viewOf(opened(["s1", "s2"])).sets[0]).toMatchObject({ unopened: true, title: "Version s1" });
  });

  it("knows when the server has something new", () => {
    expect(hasNews(opened(["s1", "s2"]), [{ ...samplePlan(), searchId: "s1" }])).toBe(true);
    expect(hasNews(opened(["s1"]), [{ ...samplePlan(), searchId: "s1" }])).toBe(false);
  });

  it("fills an older version, or goes back to the newest when it cannot", () => {
    const { sets, chat } = viewOf(opened(["s1", "s2"]));
    const shown = planReducer(planReducer(INITIAL_STATE, { type: "restore", sets, index: 1, chat }), { type: "select", index: 0 });
    const filled = planReducer(shown, { type: "fill", plan: { ...samplePlan(), searchId: "s1" } });
    expect(filled.sets[0].unopened).toBeUndefined();
    expect(planReducer(shown, { type: "unavailable" }).index).toBe(1);
  });
});

describe("picking up a run", () => {
  const wait = vi.fn(async () => undefined);
  const follow = (answers: FetchedPlan[], knownIds: string[] = [], signal = new AbortController().signal) => {
    const onRun = vi.fn();
    let i = 0;
    const result = followRun({ runId: "r", knownIds: new Set(knownIds), ask: async () => answers[Math.min(i++, answers.length - 1)], onRun, signal, wait });
    return { result, onRun };
  };

  it("waits while it runs and through a lost connection, then hands over the plan", async () => {
    const offline: FetchedPlan[] = Array.from({ length: 50 }, () => ({ ok: false, reason: "offline" }));
    const { result, onRun } = follow([opened([], { run: running }), ...offline, opened(["s1"])]);
    expect(await result).toMatchObject({ kind: "done" });
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("does not take the version it already has for the new one", async () => {
    const { result } = follow([opened(["s1"], { run: running }), opened(["s1", "s2"])], ["s1"]);
    const done = await result;
    expect(done.kind === "done" && done.opened.versions).toHaveLength(2);
  });

  it("reports a failed run, and one that left no trace", async () => {
    expect(await follow([opened([], { run: { ...running, status: "failed", code: "timeout" } })]).result).toEqual({ kind: "failed", code: "timeout" });
    expect(await follow([{ ok: false, reason: "missing" }]).result).toEqual({ kind: "failed", code: "internal" });
    expect(await follow([opened([], { run: running })]).result).toEqual({ kind: "failed", code: "timeout" });
  });

  it("does not report how an older run ended", async () => {
    const old = opened(["s1"], { run: { ...running, runId: "old", status: "failed", code: "timeout" } });
    expect(await follow([old, opened(["s1", "s2"])], ["s1"]).result).toMatchObject({ kind: "done" });
  });

  it("stops asking when the page moves on", async () => {
    const abort = new AbortController();
    abort.abort();
    expect(await follow([opened(["s1"])], [], abort.signal).result).toEqual({ kind: "cancelled" });
  });
});
