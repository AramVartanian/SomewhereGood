import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/plans/[id]/route";
import { middleware } from "@/middleware";
import { planRequestSchema } from "@/lib/plan/request";
import { loadSearch, saveSearch } from "@/lib/plan/store";
import { newPlanId } from "@/lib/plans/id";
import { logRun } from "@/lib/plans/logRun";
import { startRunKeeper } from "@/lib/plans/runKeeper";
import { loadRun, loadStoredPlan, noteSearch, updatePrefs } from "@/lib/plans/store";
import { forgetSearches, recordSearch, type SearchLog } from "@/lib/searches";
import { RECORDS, samplePlan } from "./share-fixtures";

vi.mock("@/lib/searches", () => ({ forgetSearches: vi.fn(async () => undefined), recordSearch: vi.fn(async () => undefined) }));

const input = (planId: string) => planRequestSchema.parse({ request: "Sushi", planId });
const remove = (id: string) => DELETE(new NextRequest(`https://app.example/api/plans/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
const log = (id: string): SearchLog => ({ id, parentId: null, sessionId: null, request: "Sushi", location: "zurich", context: input(newPlanId()).context, plan: null, toolCalls: 0, durationMs: 1, errorCode: null });

beforeEach(() => vi.clearAllMocks());

describe("deleting a plan", () => {
  it("reaches failed runs and versions that were dropped long ago", async () => {
    const planId = newPlanId();
    await startRunKeeper(input(planId), "run-1").finish({ ...samplePlan(), searchId: "kept" }, null);
    await noteSearch(planId, "failed-run");
    await noteSearch(planId, "dropped-version");
    expect((await remove(planId)).status).toBe(200);
    expect(vi.mocked(forgetSearches).mock.calls[0][0]).toEqual(expect.arrayContaining(["failed-run", "dropped-version", "kept"]));
  });

  it("stops a run that is still going and leaves nothing of it behind", async () => {
    const planId = newPlanId();
    const keeper = startRunKeeper(input(planId), "run-2");
    keeper.note({ type: "step", id: "a", text: "Searching", status: "active" });
    expect(await keeper.isStopped()).toBe(false);
    await vi.waitFor(async () => expect((await loadRun(planId))?.steps).toHaveLength(1));
    await remove(planId);
    expect(await keeper.isStopped()).toBe(true);

    keeper.note({ type: "step", id: "b", text: "Comparing", status: "active" });
    const plan = { ...samplePlan(), searchId: "late" };
    await saveSearch("late", { request: "Sushi", location: "zurich", plan, places: RECORDS });
    expect(await keeper.finish(plan, null)).toBe(false);
    await logRun(planId, log("late"));
    expect(recordSearch).toHaveBeenCalled();
    expect(forgetSearches).toHaveBeenLastCalledWith(["late"]);
    expect(await loadSearch("late")).toBeNull();
    expect(await loadRun(planId)).toBeNull();
    expect(await loadStoredPlan(planId)).toBeNull();
    expect(await updatePrefs(planId, { kept: true })).toBeNull();
  });

  it("lets the same plan be planned again", async () => {
    const planId = newPlanId();
    await startRunKeeper(input(planId), "run-3").finish(samplePlan(), null);
    await remove(planId);
    expect(await startRunKeeper(input(planId), "run-4").finish(samplePlan(), null)).toBe(true);
  });
});

describe("a plan that was never kept", () => {
  const change = (planId: string) => planRequestSchema.parse({ request: "Cheaper", planId, previousSearchId: crypto.randomUUID(), base: { request: "Sushi", ownWords: true } });

  it("is kept from its next change on", async () => {
    const planId = newPlanId();
    expect(await startRunKeeper(change(planId), "run-5").finish(samplePlan(), null)).toBe(true);
    expect(await loadStoredPlan(planId)).toMatchObject({ request: "Sushi", ownWords: true, versions: [{ asked: "Cheaper" }] });
  });

  it("does not come back when it was deleted", async () => {
    const planId = newPlanId();
    await startRunKeeper(input(planId), "run-6").finish(samplePlan(), null);
    await remove(planId);
    expect(await startRunKeeper(change(planId), "run-7").finish(samplePlan(), null)).toBe(false);
    expect(await loadStoredPlan(planId)).toBeNull();
  });
});

describe("writes from other websites", () => {
  const send = (method: string, headers: Record<string, string>, path = "/api/plan") => middleware(new NextRequest(`https://app.example${path}`, { method, headers: { host: "app.example", ...headers } })).status;

  it("are refused, also from browsers that only send Origin", () => {
    expect(send("POST", { "sec-fetch-site": "cross-site" })).toBe(403);
    expect(send("POST", { origin: "https://evil.example" })).toBe(403);
    expect(send("DELETE", { origin: "null" })).toBe(403);
  });

  it("do not get in the way of the site itself, of reading and of pages", () => {
    expect(send("POST", { "sec-fetch-site": "same-origin" })).toBe(200);
    expect(send("POST", { origin: "https://app.example" })).toBe(200);
    expect(send("GET", { "sec-fetch-site": "cross-site" })).toBe(200);
    expect(send("GET", { "sec-fetch-site": "cross-site" }, "/")).toBe(200);
  });
});
