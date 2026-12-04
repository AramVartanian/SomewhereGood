import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isShareId, sharePath } from "@/lib/share/id";
import { loadSharedPlan } from "@/lib/share/load";
import { toSkeleton } from "@/lib/share/skeleton";
import { loadShare, newShareId, saveShare, shareIdForSearch } from "@/lib/share/store";
import { kv } from "@/lib/redis";
import { RECORDS, samplePlan } from "./share-fixtures";

const NOW = new Date("2026-12-04T10:00:00Z");

/** The in-memory store is shared by the whole test process. */
function clearMemoryStore(): void {
  (globalThis as unknown as Record<symbol, Map<string, unknown> | undefined>)[Symbol.for("somewhere-good.memory-store")]?.clear();
}

function lookup(missing: string[] = []) {
  return vi.fn(async (id: string) => (missing.includes(id) ? null : (RECORDS.find((r) => r.id === id) ?? null)));
}

describe("share ids", () => {
  it("are 12 URL-safe characters and differ each time", () => {
    const ids = new Set(Array.from({ length: 50 }, newShareId));
    expect(ids.size).toBe(50);
    for (const id of ids) expect(isShareId(id)).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isShareId("short")).toBe(false);
    expect(isShareId("abcdefghijk/")).toBe(false);
    expect(isShareId("abcdefghijklm")).toBe(false);
    expect(sharePath("abcdefghijkl")).toBe("/p/abcdefghijkl");
  });
});

describe("share store", () => {
  it("saves a skeleton and loads it back", async () => {
    const skeleton = toSkeleton(samplePlan());
    const id = await saveShare(skeleton);
    expect(await loadShare(id)).toEqual(skeleton);
  });

  it("answers null for unknown, malformed or tampered records", async () => {
    expect(await loadShare("unknownunkno")).toBeNull();
    expect(await loadShare("../../etc")).toBeNull();
    await kv().set("share:tamperedXXXX", { version: 2, title: "x" }, 60);
    expect(await loadShare("tamperedXXXX")).toBeNull();
  });

  it("rejects a record with text longer than a skeleton can hold", async () => {
    const skeleton = toSkeleton(samplePlan());
    await kv().set("share:tooLongXXXXX", { ...skeleton, title: "x".repeat(161) }, 60);
    expect(await loadShare("tooLongXXXXX")).toBeNull();
    const longWhy = { ...skeleton, sections: skeleton.sections.map((s) => ({ ...s, places: s.places.map((p) => ({ ...p, why: "x".repeat(601) })) })) };
    await kv().set("share:tooLongWhyXX", longWhy, 60);
    expect(await loadShare("tooLongWhyXX")).toBeNull();
  });
});

describe("loadSharedPlan", () => {
  beforeEach(clearMemoryStore);
  afterEach(() => vi.restoreAllMocks());

  it("fills the skeleton from Google once and caches each place for the hour", async () => {
    const id = await saveShare(toSkeleton(samplePlan()));
    const fetchPlace = lookup();

    const first = await loadSharedPlan(id, NOW, fetchPlace);
    const second = await loadSharedPlan(id, NOW, fetchPlace);

    expect(first.status).toBe("ok");
    const plan = first.status === "ok" ? first.plan : null;
    expect(plan?.title).toBe("A quiet birthday dinner");
    expect(plan?.sections[0].places[0].name).toBe("Kronenhalle");
    expect(second).toEqual(first);
    expect(fetchPlace).toHaveBeenCalledTimes(3);
    expect(await kv().get("place:ChIJdinner")).toMatchObject({ name: "Kronenhalle" });
  });

  it("several share ids of the same places cost no extra lookups", async () => {
    const fetchPlace = lookup();
    const a = await saveShare(toSkeleton(samplePlan()));
    const b = await saveShare(toSkeleton(samplePlan()));
    expect(a).not.toBe(b);

    await loadSharedPlan(a, NOW, fetchPlace);
    await loadSharedPlan(b, NOW, fetchPlace);

    expect(fetchPlace).toHaveBeenCalledTimes(3);
  });

  it("caches the places of a partial result, and the next view fetches only the misses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await saveShare(toSkeleton(samplePlan()));
    const flaky = vi.fn(async (placeId: string) => {
      if (placeId === "ChIJbar") throw new Error("503");
      return RECORDS.find((r) => r.id === placeId) ?? null;
    });

    const partial = await loadSharedPlan(id, NOW, flaky);
    expect(partial.status === "ok" && partial.plan.sections.map((s) => s.heading)).toEqual(["Dinner"]);

    const fetchPlace = lookup();
    const full = await loadSharedPlan(id, NOW, fetchPlace);
    expect(fetchPlace.mock.calls.map(([placeId]) => placeId)).toEqual(["ChIJbar"]);
    expect(full.status === "ok" && full.plan.sections.map((s) => s.heading)).toEqual(["Dinner", "Nightcap"]);
  });

  it("asks the daily lookup budget for the misses only, and says limited when it is used up", async () => {
    const id = await saveShare(toSkeleton(samplePlan()));
    const allow = vi.fn(async () => false);
    const fetchPlace = lookup();

    expect(await loadSharedPlan(id, NOW, fetchPlace, allow)).toEqual({ status: "limited" });
    expect(allow).toHaveBeenCalledWith(3);
    expect(fetchPlace).not.toHaveBeenCalled();

    await loadSharedPlan(id, NOW, fetchPlace);
    const cachedOnly = vi.fn(async () => false);
    expect((await loadSharedPlan(id, NOW, fetchPlace, cachedOnly)).status).toBe("ok");
    expect(cachedOnly).not.toHaveBeenCalled();
  });

  it("answers missing for an unknown id and when no place is left", async () => {
    expect(await loadSharedPlan("nothingHere0", NOW, lookup())).toEqual({ status: "missing" });
    const id = await saveShare(toSkeleton(samplePlan()));
    expect(await loadSharedPlan(id, NOW, lookup(RECORDS.map((r) => r.id)))).toEqual({ status: "missing" });
  });

  it("throws when Google fails for every place", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await saveShare(toSkeleton(samplePlan()));
    await expect(loadSharedPlan(id, NOW, async () => Promise.reject(new Error("down")))).rejects.toThrow("No place");
  });
});

describe("share by search", () => {
  beforeEach(clearMemoryStore);

  it("points a search at its share id for 30 days, and reads it back", async () => {
    const searchId = "3f0e8a52-6f0b-4a53-9a4b-0c1f6f1d2e3a";
    expect(await shareIdForSearch(searchId)).toBeNull();
    const id = await saveShare(toSkeleton(samplePlan()), searchId);
    expect(await shareIdForSearch(searchId)).toBe(id);
  });

  it("ignores a stored value that is not a share id", async () => {
    await kv().set("share-by-search:abc", "../../x", 60);
    expect(await shareIdForSearch("abc")).toBeNull();
  });
});
