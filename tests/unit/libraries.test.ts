import { describe, expect, it, vi } from "vitest";
import { createLocalList, type LocalStore } from "@/lib/localList";
import { createPlaceLibrary, keptInPlan, MAX_PLACES, placesByCity } from "@/lib/places/library";
import { cityName } from "@/lib/plan/cityName";
import { createPlanLibrary, MAX_PLANS, shownPlans, UNDO_MS } from "@/lib/plans/library";
import { samplePlan } from "./share-fixtures";

const DAY = 24 * 60 * 60 * 1000;
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

function memory(): LocalStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("a list in the browser", () => {
  const firstThree = (items: readonly string[]) => items.slice(0, 3);
  const strings = (item: unknown) => (typeof item === "string" ? item : null);

  it("keeps the same array until something changes and tells listeners when it does", () => {
    const store = memory();
    const list = createLocalList("k", strings, firstThree, () => store);
    const listener = vi.fn();
    const leave = list.subscribe(listener);
    expect(list.change((items) => ["a", ...items])).toBe(true);
    expect(list.read()).toBe(list.read());
    list.change((items) => items);
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    list.change(() => ["b"]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("is empty with damaged, foreign or blocked storage", () => {
    const store = memory();
    const list = createLocalList("k", strings, firstThree, () => store);
    store.data.set("k", "{oops");
    expect(list.read()).toEqual([]);
    store.data.set("k", JSON.stringify(["a", 1, "b", "c", "d"]));
    expect(list.read()).toEqual(["a", "b", "c"]);
    const blocked = createLocalList("k", strings, firstThree, () => null);
    expect(blocked.read()).toEqual([]);
    expect(blocked.change(() => ["a"])).toBe(false);
  });
});

describe("your plans", () => {
  const T = Date.now();
  const plan = (searchId: string, title = "Dinner") => ({ ...samplePlan(), searchId, title });

  it("lists a plan once and follows its newest version", () => {
    const library = createPlanLibrary(() => memoryStore);
    const memoryStore = memory();
    library.remember(A, plan("s1"), false, T + 1);
    library.remember(B, plan("s2"), false, T + 2);
    library.remember(A, plan("s3", "Cheaper dinner"), false, T + 3);
    expect(library.read().map((e) => [e.id, e.title, e.touchedAt])).toEqual([
      [A, "Cheaper dinner", T + 3],
      [B, "Dinner", T + 2],
    ]);
    library.remember(A, plan("s3", "Cheaper dinner"), false, T + 9);
    expect(library.read()[0].touchedAt).toBe(T + 3);
  });

  it("shows saved plans first and drops what the server no longer has", () => {
    const store = memory();
    const library = createPlanLibrary(() => store);
    library.remember(A, plan("s1"), true, T + 0);
    library.remember(B, plan("s2"), false, T + 0);
    expect(shownPlans(library.read(), T + 29 * DAY)).toMatchObject({ kept: [{ id: A }], recent: [{ id: B }] });
    expect(shownPlans(library.read(), T + 31 * DAY)).toMatchObject({ kept: [{ id: A }], recent: [] });
    expect(shownPlans(library.read(), T + 366 * DAY).kept).toEqual([]);
  });

  it("deletes on the server only after Undo has passed, and tries again when that fails", async () => {
    const store = memory();
    const remove = vi.fn(async () => false);
    const library = createPlanLibrary(() => store, remove);
    library.remember(A, plan("s1"), false, T + 0);
    library.markDeleted(A, T + 1000);
    expect(shownPlans(library.read(), T + 1000).recent).toEqual([]);
    await library.sweep(T + 1000 + UNDO_MS - 1);
    expect(remove).not.toHaveBeenCalled();
    await library.sweep(T + 1000 + UNDO_MS);
    expect(library.read()).toHaveLength(1);
    remove.mockResolvedValue(true);
    await library.sweep(T + 1000 + UNDO_MS);
    expect(library.read()).toEqual([]);
  });

  it("brings a plan back with Undo", async () => {
    const store = memory();
    const remove = vi.fn(async () => true);
    const library = createPlanLibrary(() => store, remove);
    library.remember(A, plan("s1"), false, T + 0);
    library.markDeleted(A, T);
    library.undoDelete(A);
    await library.sweep(T + DAY);
    expect(remove).not.toHaveBeenCalled();
    expect(shownPlans(library.read(), T + DAY).recent).toHaveLength(1);
  });

  it("never pushes a saved plan or an open delete out of a long list", () => {
    const store = memory();
    const library = createPlanLibrary(() => store);
    library.remember(A, plan("s1"), true, T);
    library.remember(B, plan("s2"), false, T);
    library.markDeleted(B, T);
    for (let i = 0; i < MAX_PLANS + 20; i++) library.remember(crypto.randomUUID(), plan(`n${i}`), false, T);
    const ids = library.read().map((e) => e.id);
    expect(ids).toHaveLength(MAX_PLANS);
    expect(ids).toEqual(expect.arrayContaining([A, B]));
  });

  it("deletes at once when the visitor leaves the site", async () => {
    const store = memory();
    const remove = vi.fn(async () => true);
    const library = createPlanLibrary(() => store, remove);
    library.remember(A, plan("s1"), false, T);
    library.markDeleted(A, T);
    await library.sweep(T + 1, 0);
    expect(remove).toHaveBeenCalledWith(A);
  });
});

describe("your places", () => {
  it("keeps only the id and our own text, and groups by city", () => {
    const store = memory();
    const library = createPlaceLibrary(() => store);
    const plan = samplePlan();
    const [place] = plan.sections[0].places;
    library.add(place, plan, "zurich", 1);
    library.add(place, plan, "zurich", 2);
    expect(library.read()).toHaveLength(1);
    expect(store.data.get("sg:places")).not.toContain(place.name);
    library.add({ ...place, id: "x" }, { ...plan, location: "40001 Segovia, Spain" }, "segovia", 3);
    expect(placesByCity(library.read()).map((c) => c.city)).toEqual(["Segovia", cityName(plan.location)]);
    library.remove("x");
    expect(library.read()).toHaveLength(1);
  });

  it("says when it is full instead of dropping an older heart", () => {
    const store = memory();
    const library = createPlaceLibrary(() => store);
    const plan = samplePlan();
    const [place] = plan.sections[0].places;
    for (let i = 0; i < MAX_PLACES; i++) expect(library.add({ ...place, id: `p${i}` }, plan, "zurich", i)).toBe(true);
    expect(library.add({ ...place, id: "one-more" }, plan, "zurich")).toBe(false);
    expect(library.read().some((e) => e.id === "p0")).toBe(true);
  });

  it("sends the hearted places of the plan, main picks first", () => {
    const plan = samplePlan();
    const ids = plan.sections.flatMap((s) => s.places.map((p) => p.id));
    const kept = keptInPlan(plan, new Set([...ids, "elsewhere"]));
    expect(kept.length).toBeLessThanOrEqual(6);
    expect(kept).not.toContain("elsewhere");
    expect(kept[0]).toBe(plan.sections[0].places[0].id);
  });
});

describe("cityName", () => {
  it.each([
    ["40001 Segovia, Castile and Leon, Spain", "Segovia"],
    ["8001 Zürich, Switzerland", "Zürich"],
    ["Zurich", "Zurich"],
    ["Lisboa 1100-148, Portugal", "Lisboa"],
    ["London SW1A 1AA, UK", "London"],
    ["New York, NY, USA", "New York"],
    ["", ""],
  ])("%s", (given, shown) => expect(cityName(given)).toBe(shown));
});
