import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH } from "@/app/api/plans/[id]/route";
import { POST as stop } from "@/app/api/plans/[id]/stop/route";
import { planRequestSchema } from "@/lib/plan/request";
import { isPlanId, newPlanId, planIdFromPath, withoutPlanIds } from "@/lib/plans/id";
import { findSearch, openVersion, type OpenDeps } from "@/lib/plans/open";
import { startRunKeeper } from "@/lib/plans/runKeeper";
import { isStopRequested, KEPT_TTL_S, loadPrefs, loadRun, loadStoredPlan, MAX_VERSIONS, RECENT_TTL_S, updatePrefs } from "@/lib/plans/store";
import type { OpenedPlan } from "@/lib/plans/types";
import { kv } from "@/lib/redis";
import { saveShare, loadShare } from "@/lib/share/store";
import { toSkeleton } from "@/lib/share/skeleton";
import type { Plan } from "@/lib/plan/types";
import { RECORDS, REQUEST_TEXT, samplePlan } from "./share-fixtures";

const RUN = "11111111-1111-4111-8111-111111111111";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (id: string, method = "GET", body?: unknown, query = "") =>
  new NextRequest(`https://app.example/api/plans/${id}${query}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

const input = (planId: string, extra: Record<string, unknown> = {}) =>
  planRequestSchema.parse({ request: REQUEST_TEXT, location: "Zurich", planId, ownWords: true, ...extra });

const deps = (over: Partial<OpenDeps> = {}): OpenDeps => ({
  fetchPlace: vi.fn(async (id: string) => RECORDS.find((r) => r.id === id) ?? null),
  allowLookups: vi.fn(async () => true),
  computeLeg: vi.fn(async (r) => ({ fromPlaceId: r.fromPlaceId, toPlaceId: r.toPlaceId, mode: "walk" as const, minutes: 6, segments: [], estimated: false })),
  now: () => new Date("2026-12-20T10:00:00Z"),
  ...over,
});

async function finishedPlan(planId = newPlanId(), plan: Plan = samplePlan()): Promise<string> {
  const keeper = startRunKeeper(input(planId), RUN);
  keeper.note({ type: "step", id: "search-1", text: "Looking for quiet rooms", status: "done" });
  await keeper.finish({ ...plan, agent: keeper.agentRecord(9) }, { kind: "minutes", minutes: 10 });
  return planId;
}

afterEach(() => vi.restoreAllMocks());

describe("plan addresses", () => {
  it("makes random ids the server accepts, also without a secure page", () => {
    const direct = newPlanId();
    vi.spyOn(crypto, "randomUUID").mockImplementation(undefined as never);
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    const fallback = newPlanId();
    delete (crypto as { randomUUID?: unknown }).randomUUID;
    expect(isPlanId(direct)).toBe(true);
    expect(isPlanId(fallback)).toBe(true);
    expect(isPlanId("../x")).toBe(false);
  });

  it("reads the id from an address and hides it from analytics", () => {
    const id = newPlanId();
    expect(planIdFromPath(`/plan/${id}`)).toBe(id);
    expect(planIdFromPath("/plan/nope")).toBeNull();
    expect(planIdFromPath("/plans")).toBeNull();
    expect(withoutPlanIds(`https://a.example/plan/${id}?x=1`)).toBe("https://a.example/plan/[id]?x=1");
    expect(withoutPlanIds("/p/abcdefghijkl")).toBe("/p/[id]");
    expect(withoutPlanIds("/plans")).toBe("/plans");
  });
});

describe("keeping a run", () => {
  it("keeps the steps while it runs and our own text when it ends, never what Google returned", async () => {
    const planId = newPlanId();
    const keeper = startRunKeeper(input(planId), RUN);
    keeper.note({ type: "step", id: "a", text: "Reading", status: "active" });
    keeper.note({ type: "step", id: "a", text: "Reading", status: "done" });
    await vi.waitFor(async () => expect((await loadRun(planId))?.steps).toEqual([{ id: "a", text: "Reading", status: "done" }]));
    expect((await loadRun(planId))?.status).toBe("running");

    expect(await keeper.finish({ ...samplePlan(), agent: keeper.agentRecord(9) }, null)).toBe(true);

    expect(await loadRun(planId)).toBeNull();
    const stored = JSON.stringify(await kv().get(`saved:${planId}`));
    expect(stored).toContain("A quiet birthday dinner");
    for (const google of ["Kronenhalle", "Rämistrasse", "47.37", "maps.google"]) expect(stored).not.toContain(google);
  });

  it("does not bring a deleted plan back when its run ends later", async () => {
    const planId = newPlanId();
    const keeper = startRunKeeper(input(planId), RUN);
    await vi.waitFor(async () => expect(await loadStoredPlan(planId)).not.toBeNull());
    await DELETE(req(planId, "DELETE"), ctx(planId));
    expect(await keeper.finish(samplePlan(), null)).toBe(false);
    expect(await loadStoredPlan(planId)).toBeNull();
  });

  it("keeps the newest versions only and what was asked for each change", async () => {
    const planId = await finishedPlan();
    for (let i = 0; i < MAX_VERSIONS; i++) {
      const change = startRunKeeper(input(planId, { previousSearchId: RUN, asked: `Change ${i}` }), RUN);
      await change.finish({ ...samplePlan(), searchId: `s${i}` }, null);
    }
    const versions = (await loadStoredPlan(planId))?.versions ?? [];
    expect(versions).toHaveLength(MAX_VERSIONS);
    expect(versions[0].asked).toBe("Change 0");
  });

  it("says a plan was not saved when storage is down, and does not throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(kv(), "get").mockRejectedValue(new Error("down"));
    const keeper = startRunKeeper(input(newPlanId()), RUN);
    keeper.note({ type: "step", id: "a", text: "Reading", status: "done" });
    expect(await keeper.finish(samplePlan(), null)).toBe(false);
    expect(await keeper.isStopped()).toBe(false);
    await expect(keeper.fail("timeout")).resolves.toBeUndefined();
  });

  it("does nothing without a plan id", async () => {
    const keeper = startRunKeeper(planRequestSchema.parse({ request: REQUEST_TEXT }), RUN);
    expect(await keeper.finish(samplePlan(), null)).toBe(false);
  });
});

describe("opening a version", () => {
  it("fills an old version with current places and routes, and can be changed again", async () => {
    const planId = await finishedPlan();
    const searchId = samplePlan().searchId;
    await kv().remove(`plan:${searchId}`, ...RECORDS.map((r) => `place:${r.id}`));
    const d = deps();

    const search = await findSearch(searchId, planId, d);

    expect(search?.plan.sections[0].places[0].name).toBe("Kronenhalle");
    expect(search?.plan.reply).toBe("Here is a calm evening for your mum.");
    expect(search?.plan.legs).toHaveLength(1);
    expect(search?.plan.agent).toEqual({ steps: [{ id: "search-1", text: "Looking for quiet rooms" }], placesChecked: 9 });
    expect(search?.walkLimit).toEqual({ kind: "minutes", minutes: 10 });
    expect(search?.places).toHaveLength(3);
    await findSearch(searchId, planId, d);
    expect(d.fetchPlace).toHaveBeenCalledTimes(3);
  });

  it("finds nothing without the plan it belongs to, and stays inside the daily budget", async () => {
    const planId = await finishedPlan();
    const searchId = samplePlan().searchId;
    await kv().remove(`plan:${searchId}`, ...RECORDS.map((r) => `place:${r.id}`));
    expect(await findSearch(searchId, undefined, deps())).toBeNull();
    expect(await findSearch(searchId, newPlanId(), deps())).toBeNull();

    const broke = deps({ allowLookups: async () => false });
    const stored = await loadStoredPlan(planId);
    expect(await openVersion(stored!, stored!.versions[0], broke)).toEqual({ status: "limited" });
    expect(broke.fetchPlace).not.toHaveBeenCalled();

    const gone = deps({ fetchPlace: async () => null });
    expect(await openVersion(stored!, stored!.versions[0], gone)).toEqual({ status: "missing" });
  });
});

describe("the saved plan route", () => {
  let planId: string;
  beforeEach(async () => {
    const plan = samplePlan();
    planId = await finishedPlan();
    await kv().set(`plan:${plan.searchId}`, { request: REQUEST_TEXT, location: "zurich", plan, places: RECORDS }, 3600);
  });

  it("returns the plan with its newest version filled in", async () => {
    const res = await GET(req(planId), ctx(planId));
    const body = (await res.json()) as OpenedPlan;
    expect(body).toMatchObject({ ok: true, request: REQUEST_TEXT, ownWords: true, location: "zurich", prefs: { kept: false, booked: [] }, run: null });
    expect(body.versions[0].plan?.title).toBe("A quiet birthday dinner");
  });

  it("answers 404 for unknown and malformed ids", async () => {
    for (const id of [newPlanId(), "x"]) expect((await GET(req(id), ctx(id))).status).toBe(404);
    expect((await PATCH(req(newPlanId(), "PATCH", { kept: true }), ctx(newPlanId()))).status).toBe(404);
  });

  it("keeps a saved plan for a year and remembers what was booked", async () => {
    const expire = vi.spyOn(kv(), "expire");
    const res = await PATCH(req(planId, "PATCH", { kept: true }), ctx(planId));
    expect(await res.json()).toEqual({ ok: true, prefs: { kept: true, booked: [] } });
    expect(expire).toHaveBeenCalledWith(`saved:${planId}`, KEPT_TTL_S);
    await PATCH(req(planId, "PATCH", { booked: ["ChIJdinner"] }), ctx(planId));
    expect(await loadPrefs(planId)).toEqual({ kept: true, booked: ["ChIJdinner"] });
    await updatePrefs(planId, { kept: false });
    expect(expire).toHaveBeenLastCalledWith(`saved:${planId}`, RECENT_TTL_S);
  });

  it.each([{}, { kept: "yes" }, { other: 1 }, { booked: Array.from({ length: 41 }, (_, i) => `p${i}`) }, { booked: ["x".repeat(9_000)] }])("refuses the change %#", async (body) => {
    expect((await PATCH(req(planId, "PATCH", body), ctx(planId))).status).toBe(400);
  });

  it("deletes the plan, its share link and the one hour copy", async () => {
    const searchId = samplePlan().searchId;
    const shareId = await saveShare(toSkeleton(samplePlan()), searchId);
    expect((await DELETE(req(planId, "DELETE"), ctx(planId))).status).toBe(200);
    expect(await loadStoredPlan(planId)).toBeNull();
    expect(await loadShare(shareId)).toBeNull();
    expect(await kv().get(`plan:${searchId}`)).toBeNull();
    expect((await DELETE(req(planId, "DELETE"), ctx(planId))).status).toBe(200);
  });

  it("answers 500 in plain words when storage fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(kv(), "get").mockRejectedValue(new Error("secret detail"));
    const res = await GET(req(planId), ctx(planId));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("stopping a run", () => {
  it("marks the running update and nothing else", async () => {
    const planId = newPlanId();
    const idle = await stop(req(planId, "POST"), ctx(planId));
    expect(await idle.json()).toEqual({ ok: false });

    const keeper = startRunKeeper(input(planId), RUN);
    await vi.waitFor(async () => expect((await loadRun(planId))?.status).toBe("running"));
    expect(await (await stop(req(planId, "POST"), ctx(planId))).json()).toEqual({ ok: true });
    expect(await isStopRequested(RUN)).toBe(true);
    expect(await keeper.isStopped()).toBe(true);
    await keeper.fail("stopped");
    expect(await loadRun(planId)).toMatchObject({ status: "failed", code: "stopped" });
    expect((await stop(req("x", "POST"), ctx("x"))).status).toBe(404);
  });
});
