import { afterEach, describe, expect, it, vi } from "vitest";
import { isShareId, sharePath } from "@/lib/share/id";
import { loadSharedPlan } from "@/lib/share/load";
import { toSkeleton } from "@/lib/share/skeleton";
import { loadShare, loadSharePlaces, newShareId, saveShare } from "@/lib/share/store";
import { kv } from "@/lib/redis";
import { RECORDS, samplePlan } from "./share-fixtures";

const NOW = new Date("2026-12-04T10:00:00Z");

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
});

describe("loadSharedPlan", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fills the skeleton from Google once and caches the places for the hour", async () => {
    const id = await saveShare(toSkeleton(samplePlan()));
    const fetchPlace = lookup();

    const first = await loadSharedPlan(id, NOW, fetchPlace);
    const second = await loadSharedPlan(id, NOW, fetchPlace);

    expect(first?.title).toBe("A quiet birthday dinner");
    expect(first?.sections[0].places[0].name).toBe("Kronenhalle");
    expect(second).toEqual(first);
    expect(fetchPlace).toHaveBeenCalledTimes(3);
    expect(await loadSharePlaces(id)).toHaveLength(3);
  });

  it("answers null for an unknown id and when no place is left", async () => {
    expect(await loadSharedPlan("nothingHere0", NOW, lookup())).toBeNull();
    const id = await saveShare(toSkeleton(samplePlan()));
    expect(await loadSharedPlan(id, NOW, lookup(RECORDS.map((r) => r.id)))).toBeNull();
  });

  it("shows what it could fetch without caching a partial result", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await saveShare(toSkeleton(samplePlan()));
    const flaky = vi.fn(async (placeId: string) => {
      if (placeId === "ChIJbar") throw new Error("503");
      return RECORDS.find((r) => r.id === placeId) ?? null;
    });

    const plan = await loadSharedPlan(id, NOW, flaky);

    expect(plan?.sections.map((s) => s.heading)).toEqual(["Dinner"]);
    expect(await loadSharePlaces(id)).toBeNull();
  });

  it("throws when Google fails for every place", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await saveShare(toSkeleton(samplePlan()));
    await expect(loadSharedPlan(id, NOW, async () => Promise.reject(new Error("down")))).rejects.toThrow("No place");
  });
});
