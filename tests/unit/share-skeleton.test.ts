import { describe, expect, it } from "vitest";
import { hydrateShare, skeletonPlaceIds } from "@/lib/share/hydrate";
import { cityLabel, SKELETON_LIMITS, toSkeleton } from "@/lib/share/skeleton";
import { RECORDS, REQUEST_TEXT, samplePlan } from "./share-fixtures";

const NOW = new Date("2026-12-04T10:00:00Z");
const SHARE_ID = "abcDEF123_-x";

describe("toSkeleton", () => {
  it("keeps our own text, ids and pins", () => {
    const skeleton = toSkeleton(samplePlan());

    expect(skeleton).toMatchObject({ version: 1, title: "A quiet birthday dinner", dayName: "Saturday", location: "Zürich" });
    expect(skeleton.sections[0]).toEqual({
      heading: "Dinner",
      subtitle: "Calm and classic",
      places: [
        { id: "ChIJdinner", number: 1, pinLabel: "1", isMain: true, why: "Classic room with soft light", highlight: "soft light", plannedTime: "19:00" },
        { id: "ChIJdinnerAlt", number: 1, pinLabel: "1a", isMain: false, why: "Old guild hall, quiet tables", highlight: null, plannedTime: null },
      ],
    });
    expect(skeleton.timeline).toEqual([
      { time: "19:00", label: "Dinner", placeId: "ChIJdinner", number: 1 },
      { time: "21:30", label: "A nightcap", placeId: "ChIJbar", number: 2 },
    ]);
  });

  it("cuts model-written text to realistic lengths", () => {
    const plan = samplePlan();
    const long = (n: number) => "x".repeat(n + 50);
    const skeleton = toSkeleton({
      ...plan,
      title: long(160),
      sections: plan.sections.map((s) => ({ ...s, heading: long(160), subtitle: long(240), places: s.places.map((p) => ({ ...p, why: long(600), highlight: long(200) })) })),
      timeline: plan.timeline.map((t) => ({ ...t, label: long(160) })),
    });

    expect(skeleton.title).toHaveLength(SKELETON_LIMITS.title);
    expect(skeleton.sections[0].heading).toHaveLength(160);
    expect(skeleton.sections[0].subtitle).toHaveLength(240);
    expect(skeleton.sections[0].places[0].why).toHaveLength(600);
    expect(skeleton.sections[0].places[0].highlight).toHaveLength(200);
    expect(skeleton.timeline[0].label).toHaveLength(160);
  });

  it("stores no Google content and none of the visitor's words", () => {
    const plan = samplePlan();
    const json = JSON.stringify(toSkeleton(plan));

    for (const record of RECORDS) {
      expect(json).not.toContain(record.name);
      expect(json).not.toContain(record.address);
      expect(json).not.toContain(record.googleMapsUri);
      expect(json).not.toContain(String(record.location.lat));
    }
    expect(json).not.toContain(REQUEST_TEXT);
    expect(json).not.toContain(plan.reply);
    expect(json).not.toContain("dietary");
    expect(json).not.toMatch(/rating|price|photo|hours|address|"needs"|"request"/);
  });

  it("labels the city without the country", () => {
    expect(cityLabel("Zürich, Switzerland")).toBe("Zürich");
    expect(cityLabel("Basel")).toBe("Basel");
    expect(cityLabel("")).toBe("");
  });
});

describe("hydrateShare", () => {
  it("rebuilds the plan from the skeleton and Google's records", () => {
    const original = samplePlan();
    const plan = hydrateShare(SHARE_ID, toSkeleton(original), RECORDS, NOW);

    expect(plan.sections).toEqual(original.sections);
    expect(plan.timeline).toEqual(original.timeline);
    expect(plan).toMatchObject({ searchId: SHARE_ID, request: "", reply: "", needs: [], followUps: [], legs: [], weather: null, location: "Zürich" });
  });

  it("drops places Google no longer returns, their stops and empty sections", () => {
    const plan = hydrateShare(SHARE_ID, toSkeleton(samplePlan()), RECORDS.filter((r) => r.id !== "ChIJbar"), NOW);

    expect(plan.sections.map((s) => s.heading)).toEqual(["Dinner"]);
    expect(plan.timeline.map((t) => t.placeId)).toEqual(["ChIJdinner"]);
    expect(plan.timeline[0].minutesFromPrevious).toBeNull();
  });

  it("lets the first alternative stand in for a missing main pick", () => {
    const plan = hydrateShare(SHARE_ID, toSkeleton(samplePlan()), RECORDS.filter((r) => r.id !== "ChIJdinner"), NOW);
    const [first] = plan.sections[0].places;

    // Numbered like a fresh plan: the stop left on the timeline comes first, then the main pick off it.
    expect(first).toMatchObject({ id: "ChIJdinnerAlt", isMain: true, number: 2, pinLabel: "2" });
    expect(plan.timeline).toMatchObject([{ placeId: "ChIJbar", number: 1 }]);
    expect(plan.sections[1].places[0]).toMatchObject({ id: "ChIJbar", pinLabel: "1" });
  });

  it("numbers what is left in order, like a fresh plan", () => {
    const plan = hydrateShare(SHARE_ID, toSkeleton(samplePlan()), RECORDS.filter((r) => r.id === "ChIJbar"), NOW);

    expect(plan.sections[0].places[0]).toMatchObject({ id: "ChIJbar", number: 1, pinLabel: "1", isMain: true });
    expect(plan.timeline).toMatchObject([{ placeId: "ChIJbar", number: 1 }]);
  });

  it("relabels alternatives after a dropped alternative", () => {
    const extra = { ...RECORDS[1], id: "ChIJdinnerAlt2" };
    const original = samplePlan();
    const skeleton = toSkeleton(original);
    const withTwoAlts = {
      ...skeleton,
      sections: [{ ...skeleton.sections[0], places: [...skeleton.sections[0].places, { ...skeleton.sections[0].places[1], id: "ChIJdinnerAlt2", pinLabel: "1b" }] }, skeleton.sections[1]],
    };

    const plan = hydrateShare(SHARE_ID, withTwoAlts, [...RECORDS.filter((r) => r.id !== "ChIJdinnerAlt"), extra], NOW);

    expect(plan.sections[0].places.map((p) => p.pinLabel)).toEqual(["1", "1a"]);
  });

  it("falls back to today when the day name is unknown", () => {
    const plan = hydrateShare(SHARE_ID, { ...toSkeleton(samplePlan()), dayName: "Someday" }, RECORDS, NOW);
    expect(plan.dayName).toBe("Friday");
  });

  it("lists each place id once", () => {
    const skeleton = toSkeleton(samplePlan());
    const doubled = { ...skeleton, sections: [...skeleton.sections, skeleton.sections[1]] };
    expect(skeletonPlaceIds(doubled)).toEqual(["ChIJdinner", "ChIJdinnerAlt", "ChIJbar"]);
  });
});
