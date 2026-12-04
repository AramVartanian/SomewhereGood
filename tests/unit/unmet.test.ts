import { describe, expect, it } from "vitest";
import type { ReviewIssue } from "@/lib/agent/review";
import { remainingIssues, unmetSentence, withUnmetNote } from "@/lib/agent/unmet";
import type { Plan } from "@/lib/plan/types";
import type { RouteLeg, RouteSegment } from "@/lib/routes/types";

const walkIssue = (limit: number, minutes = 9, source: "request" | "setting" | "vague" = "request"): ReviewIssue => ({
  kind: "walk", fromId: "a", fromName: "Cafe Sprungli", toId: "b", toName: "Lindenhof", minutes, limit, source,
});
const closed: ReviewIssue = { kind: "closed", placeId: "c", placeName: "Bar Central", time: "15:00", opensAt: "18:00" };
const budget: ReviewIssue = { kind: "budget", placeId: "d", placeName: "Kronenhalle", price: "$$$$", priceText: "from about CHF 90", budgetChf: 30, maxLevel: 2 };

const segment = (mode: RouteSegment["mode"], minutes: number): RouteSegment => ({ mode, minutes, paths: [], line: mode === "tram" ? "7" : null, color: null, fromStop: null, toStop: null, stops: null });
const leg = (mode: RouteLeg["mode"], minutes: number, segments: RouteSegment[] = [], estimated = false): RouteLeg => ({ fromPlaceId: "a", toPlaceId: "b", mode, minutes, segments, estimated });

describe("remainingIssues", () => {
  it("drops a pair joined by a short ride whose walking parts are each inside a tight limit", () => {
    const tram = leg("transit", 9, [segment("walk", 3), segment("tram", 4), segment("walk", 2)]);

    expect(remainingIssues([walkIssue(5)], [tram])).toEqual([]);
  });

  it("keeps the pair when a walking part of the ride is over the limit, or the limit is not tight", () => {
    const longWalk = leg("transit", 12, [segment("walk", 6), segment("tram", 4)]);
    const tram = leg("transit", 9, [segment("walk", 3), segment("tram", 4)]);

    expect(remainingIssues([walkIssue(5)], [longWalk])).toHaveLength(1);
    expect(remainingIssues([walkIssue(15, 17, "setting")], [tram])).toHaveLength(1);
  });

  it("uses the real walking time: drops a walk inside the limit and reports the real minutes of one over it", () => {
    expect(remainingIssues([walkIssue(5)], [leg("walk", 5)])).toEqual([]);
    expect(remainingIssues([walkIssue(5)], [leg("walk", 7)])).toEqual([walkIssue(5, 7)]);
  });

  it("keeps the estimate when the route is missing or itself an estimate, and leaves other issues alone", () => {
    expect(remainingIssues([walkIssue(5), closed], [])).toEqual([walkIssue(5), closed]);
    expect(remainingIssues([walkIssue(5)], [leg("walk", 4, [], true)])).toEqual([walkIssue(5)]);
  });
});

describe("unmetSentence", () => {
  it("names the price in CHF and the budget, also for free plans and without a price text", () => {
    expect(unmetSentence([{ ...budget, budgetChf: 0, maxLevel: 1 }])).toBe("Kronenhalle is from about CHF 90, more than the free or almost free plan you asked for.");
    expect(unmetSentence([{ ...budget, priceText: null, budgetChf: null }])).toBe("Kronenhalle is pricier, above your budget.");
  });

  it("names the walk and the size of the miss", () => {
    expect(unmetSentence([walkIssue(5)])).toBe("The walk from Cafe Sprungli to Lindenhof is about 9 minutes, over your 5 minute limit.");
  });

  it("names at most two problems in one sentence", () => {
    const text = unmetSentence([closed, budget, walkIssue(5)]) ?? "";

    expect(text).toBe("Bar Central is closed at 15:00 (it opens at 18:00), and Kronenhalle is from about CHF 90, above your CHF 30 budget.");
    expect(text.match(/\./g)?.length).toBe(1);
  });

  it("words the setting and a wish for short walks plainly, and says nothing when all is met", () => {
    expect(unmetSentence([walkIssue(15, 17, "setting")])).toContain("longer than the stay central setting allows");
    expect(unmetSentence([walkIssue(15, 17, "vague")])).toContain("longer than the short walks you asked for");
    expect(unmetSentence([])).toBeNull();
  });
});

describe("withUnmetNote", () => {
  const plan = { reply: "Cake first, then the view.", legs: [] } as unknown as Plan;

  it("adds the sentence to the reply", () => {
    expect(withUnmetNote(plan, [walkIssue(5)]).reply).toBe("Cake first, then the view. The walk from Cafe Sprungli to Lindenhof is about 9 minutes, over your 5 minute limit.");
  });

  it("returns the plan as it is when nothing is left to name", () => {
    expect(withUnmetNote(plan, [])).toBe(plan);
    expect(withUnmetNote({ ...plan, legs: [leg("walk", 4)] }, [walkIssue(5)]).reply).toBe(plan.reply);
  });
});
