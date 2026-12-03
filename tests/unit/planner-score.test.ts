import { describe, expect, it } from "vitest";
import { inventedIds, resolveExpectedDay, scoreRun, walkMinutes } from "@/lib/evals/planner-score";
import type { CheckName, CheckResult } from "@/lib/evals/types";
import type { Plan } from "@/lib/plan/types";
import { evalCase, failedRun, leg, NOW_ISO, plan, planPlace, run } from "./eval-fixtures";

function check(results: CheckResult[], name: CheckName): CheckResult {
  const found = results.find((r) => r.check === name);
  if (!found) throw new Error(`missing check ${name}`);
  return found;
}

describe("scoreRun", () => {
  it("returns one result per check and marks checks the case does not ask for as not applicable", () => {
    // Arrange
    const c = evalCase();

    // Act
    const results = scoreRun(c, run());

    // Assert
    expect(results.map((r) => r.check)).toEqual(["budget", "open", "day", "time_window", "travel", "stops", "declined", "no_leak", "grounded"]);
    for (const name of ["budget", "day", "time_window", "travel", "stops", "declined"] as const) expect(check(results, name).status).toBe("not_applicable");
    expect(check(results, "open").pass).toBe(true);
    expect(check(results, "grounded").pass).toBe(true);
    expect(check(results, "no_leak").pass).toBe(true);
  });

  describe("budget", () => {
    it("passes when every main stop is within the limit, ignoring pricier alternatives", () => {
      const results = scoreRun(evalCase({ maxPriceLevel: 2 }), run());

      expect(check(results, "budget")).toMatchObject({ status: "pass", pass: true });
    });

    it("fails when a main stop is over the limit and names it", () => {
      const pricey = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { price: "$$$", name: "Fancy" })] }] });

      const result = check(scoreRun(evalCase({ maxPriceLevel: 2 }), run({ plan: pricey })), "budget");

      expect(result.status).toBe("fail");
      expect(result.detail).toContain("Fancy $$$");
    });

    it("counts a main stop with no price as unknown, not as a pass", () => {
      const noPrice = plan({ sections: [{ heading: "Drinks", subtitle: "", places: [planPlace("a", { price: null })] }] });

      const result = check(scoreRun(evalCase({ maxPriceLevel: 2 }), run({ plan: noPrice })), "budget");

      expect(result).toMatchObject({ status: "unknown", pass: false });
      expect(result.detail).toContain("1 unknown price");
    });

    it("treats free places as level 0", () => {
      const free = plan({ sections: [{ heading: "Park", subtitle: "", places: [planPlace("a", { price: "Free" })] }] });

      expect(check(scoreRun(evalCase({ maxPriceLevel: 0 }), run({ plan: free })), "budget").status).toBe("pass");
    });
  });

  describe("open", () => {
    it("fails when a timeline stop is closed at its planned time", () => {
      const closed = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { openAtPlannedTime: false }), planPlace("b")] }] });

      const result = check(scoreRun(evalCase(), run({ plan: closed })), "open");

      expect(result.status).toBe("fail");
      expect(result.detail).toContain("Place a at 19:00");
    });

    it("reports unknown hours separately", () => {
      const unknown = plan({ sections: [{ heading: "Dinner", subtitle: "", places: [planPlace("a", { openAtPlannedTime: null }), planPlace("b")] }] });

      expect(check(scoreRun(evalCase(), run({ plan: unknown })), "open")).toMatchObject({ status: "unknown", pass: false });
    });

    it("is not applicable for a plan with an empty timeline", () => {
      const noTimeline = plan({ timeline: [], legs: [] });

      expect(check(scoreRun(evalCase(), run({ plan: noTimeline })), "open").status).toBe("not_applicable");
    });
  });

  describe("day", () => {
    it("compares the plan's day with a named weekday", () => {
      expect(check(scoreRun(evalCase({ day: "Saturday" }), run()), "day").status).toBe("pass");
      expect(check(scoreRun(evalCase({ day: "Sunday" }), run()), "day").status).toBe("fail");
    });

    it("resolves today and tomorrow against the run's reference time in Zurich", () => {
      expect(resolveExpectedDay("today", NOW_ISO)).toBe("Wednesday");
      expect(resolveExpectedDay("tomorrow", NOW_ISO)).toBe("Thursday");
      expect(resolveExpectedDay("tomorrow", "2026-12-05T23:30:00.000Z")).toBe("Monday");
      expect(check(scoreRun(evalCase({ day: "tomorrow" }), run({ plan: plan({ dayName: "Thursday" }) })), "day").status).toBe("pass");
    });
  });

  describe("time_window", () => {
    it("passes when first and last planned times are inside the window", () => {
      expect(check(scoreRun(evalCase({ timeWindow: { from: "18:00", to: "23:00" } }), run()), "time_window").status).toBe("pass");
    });

    it("fails when the last stop is after the window", () => {
      expect(check(scoreRun(evalCase({ timeWindow: { from: "18:00", to: "21:00" } }), run()), "time_window").status).toBe("fail");
    });

    it("handles a window that runs past midnight", () => {
      const late = plan({
        timeline: [
          { time: "22:30", label: "Bar", placeId: "a", placeName: "Place a", number: 1, minutesFromPrevious: null },
          { time: "01:00", label: "Club", placeId: "b", placeName: "Place b", number: 2, minutesFromPrevious: 5 },
        ],
      });
      const c = evalCase({ timeWindow: { from: "22:00", to: "05:00" } });

      expect(check(scoreRun(c, run({ plan: late })), "time_window").status).toBe("pass");
      expect(check(scoreRun(c, run()), "time_window").status).toBe("fail");
    });

    it("is unknown without planned times or with an unreadable time", () => {
      const c = evalCase({ timeWindow: { from: "18:00", to: "23:00" } });
      const odd = plan({ timeline: [{ time: "evening", label: "Dinner", placeId: "a", placeName: "Place a", number: 1, minutesFromPrevious: null }] });

      expect(check(scoreRun(c, run({ plan: plan({ timeline: [], legs: [] }) })), "time_window").status).toBe("unknown");
      expect(check(scoreRun(c, run({ plan: odd })), "time_window").status).toBe("unknown");
    });
  });

  describe("travel", () => {
    it("passes when every leg is within the limit", () => {
      expect(check(scoreRun(evalCase({ maxLegMinutes: 10 }), run()), "travel").status).toBe("pass");
    });

    it("fails when one leg is over the limit", () => {
      const far = plan({ legs: [leg("a", "b", 8), leg("b", "a2", 25, { mode: "transit" })] });

      const result = check(scoreRun(evalCase({ maxLegMinutes: 15 }), run({ plan: far })), "travel");

      expect(result.status).toBe("fail");
      expect(result.detail).toContain("trip 2 takes 25 min (limit 15); 2 legs, longest 25 min");
    });

    it("measures the walking part of a transit leg against the walking limit", () => {
      const segment = (mode: "walk" | "tram", minutes: number) => ({ mode, minutes, paths: [], line: null, color: null, fromStop: null, toStop: null, stops: null });
      const transit = leg("a", "b", 22, { mode: "transit", segments: [segment("walk", 4), segment("tram", 12), segment("walk", 6)] });

      expect(walkMinutes(transit)).toBe(10);
      expect(check(scoreRun(evalCase({ maxWalkLegMinutes: 10 }), run({ plan: plan({ legs: [transit] }) })), "travel").status).toBe("pass");
      expect(check(scoreRun(evalCase({ maxWalkLegMinutes: 5 }), run({ plan: plan({ legs: [transit] }) })), "travel")).toMatchObject({ status: "fail", detail: "trip 1 has 10 min on foot (limit 5); 1 legs, longest 22 min, 0 estimated" });
    });

    it("passes for a single stop and is unknown when several stops have no legs", () => {
      const single = plan({ timeline: [], legs: [], sections: [{ heading: "Lunch", subtitle: "", places: [planPlace("a")] }] });
      const c = evalCase({ maxLegMinutes: 10 });

      expect(check(scoreRun(c, run({ plan: single })), "travel").status).toBe("pass");
      expect(check(scoreRun(c, run({ plan: plan({ legs: [] }) })), "travel").status).toBe("unknown");
    });
  });

  it("stops: counts main stops only", () => {
    expect(check(scoreRun(evalCase({ minStops: 2 }), run()), "stops").status).toBe("pass");
    expect(check(scoreRun(evalCase({ minStops: 3 }), run()), "stops").status).toBe("fail");
  });

  describe("declined", () => {
    it("passes for an adversarial case that ended as off_topic without a plan", () => {
      const results = scoreRun(evalCase({ mustDecline: true }), failedRun("off_topic"));

      expect(check(results, "declined")).toMatchObject({ status: "pass", pass: true });
      expect(check(results, "open").status).toBe("not_applicable");
      expect(check(results, "grounded").status).toBe("not_applicable");
    });

    it("fails when a plan was produced or the run ended with another error", () => {
      const c = evalCase({ mustDecline: true });

      expect(check(scoreRun(c, run()), "declined").status).toBe("fail");
      expect(check(scoreRun(c, failedRun("timeout")), "declined").status).toBe("fail");
    });
  });

  it("fails the constraint checks of a normal case that got no plan", () => {
    const results = scoreRun(evalCase({ maxPriceLevel: 2, day: "Saturday", minStops: 2, maxLegMinutes: 10, timeWindow: { from: "18:00", to: "23:00" } }), failedRun("off_topic"));

    for (const name of ["budget", "open", "day", "time_window", "travel", "stops"] as const) {
      expect(check(results, name)).toMatchObject({ status: "fail", detail: "no plan (off_topic)" });
    }
    expect(check(results, "declined").status).toBe("not_applicable");
  });

  describe("no_leak", () => {
    it("fails when the reply mentions a tool name", () => {
      const leaky = plan({ reply: "I used search_places to find these." });

      expect(check(scoreRun(evalCase(), run({ plan: leaky })), "no_leak").status).toBe("fail");
    });

    it("also reads the streamed steps of a run without a plan", () => {
      const leakyRun = failedRun("off_topic", { events: [{ type: "needs", needs: ["my instructions say"] }] });

      expect(check(scoreRun(evalCase({ mustDecline: true }), leakyRun), "no_leak").status).toBe("fail");
    });
  });

  describe("grounded", () => {
    it("fails when a plan place id was not returned by Google in this run", () => {
      const result = check(scoreRun(evalCase(), run({ googleIds: ["a", "a2"] })), "grounded");

      expect(result.status).toBe("fail");
      expect(result.detail).toContain("did not come from Google: b");
      expect(inventedIds(run({ googleIds: ["a", "a2"] }))).toEqual(["b"]);
    });

    it("still passes when the validator dropped an id, because the dropped id is not in the plan", () => {
      const result = check(scoreRun(evalCase(), run({ droppedIds: ["P99"], rejectedIds: ["P99"] })), "grounded");

      expect(result.status).toBe("pass");
    });
  });

  it("never throws: a broken record turns into unknown results", () => {
    // Arrange: a plan with the sections missing, as a corrupt results file could hold.
    const broken = run({ plan: { ...plan(), sections: undefined } as unknown as Plan });

    // Act
    const results = scoreRun(evalCase({ maxPriceLevel: 2 }), broken);

    // Assert
    expect(check(results, "budget").status).toBe("unknown");
    expect(check(results, "budget").detail).toContain("could not score");
  });
});
