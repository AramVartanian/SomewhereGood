import { describe, expect, it } from "vitest";
import { buildUserMessage } from "@/lib/agent/prompt";
import { weekdayValue } from "@/lib/plan/day";
import { whenLabel, whenOptions, whenTileValue } from "@/lib/plan/options";
import { plannedJsDay } from "@/lib/plan/request";
import { summarizeContext } from "@/lib/plan/summary";
import { contextForRefinement, withTypedContext } from "@/lib/plan/typedContext";
import { EMPTY_CONTEXT, fromSearchParams, planQuery, toPlanUrl } from "@/lib/plan/url";
import type { PlanContext } from "@/lib/plan/types";

/** Friday 4 December 2026. */
const FRIDAY = new Date("2026-12-04T10:00:00Z");
/** Saturday 5 December 2026, 23:30 in Zurich (22:30 UTC). */
const SATURDAY_LATE = new Date("2026-12-05T22:30:00Z");

describe("whenOptions", () => {
  it("offers today, tonight, tomorrow, the next five days by name and the weekend", () => {
    const options = whenOptions(FRIDAY);
    expect(options.map((o) => o.label)).toEqual(["Today", "Tonight", "Tomorrow", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "This weekend"]);
    expect(options.map((o) => o.value)).toEqual(["now", "tonight", "tomorrow", "sunday", "monday", "tuesday", "wednesday", "thursday", "weekend"]);
    expect(options[0].hint).toBe("Friday");
    expect(options[2].hint).toBe("Saturday");
  });

  it("has no duplicate values and never repeats today or tomorrow by name", () => {
    for (let day = 0; day < 7; day += 1) {
      const now = new Date(FRIDAY.getTime() + day * 86_400_000);
      const values = whenOptions(now).map((o) => o.value);
      expect(new Set(values).size).toBe(values.length);
      expect(values).toHaveLength(9);
    }
  });

  it("uses Zurich time for the day", () => {
    expect(whenOptions(SATURDAY_LATE)[0].hint).toBe("Saturday");
  });
});

describe("whenTileValue and whenLabel", () => {
  it("shows a weekday that is today or tomorrow as that tile", () => {
    expect(whenTileValue("friday", FRIDAY)).toBe("now");
    expect(whenTileValue("saturday", FRIDAY)).toBe("tomorrow");
    expect(whenTileValue("sunday", FRIDAY)).toBe("sunday");
    expect(whenTileValue("weekend", FRIDAY)).toBe("weekend");
    expect(whenTileValue(null, FRIDAY)).toBeNull();
  });

  it("labels every when value", () => {
    expect(whenLabel("sunday")).toBe("Sunday");
    expect(whenLabel("weekend")).toBe("This weekend");
    expect(whenLabel("now")).toBe("Today");
    expect(whenLabel(null)).toBeNull();
  });

  it("maps JS days to weekday values", () => {
    expect(weekdayValue(0)).toBe("sunday");
    expect(weekdayValue(1)).toBe("monday");
    expect(plannedJsDay("sunday", FRIDAY)).toBe(0);
  });
});

describe("summarizeContext", () => {
  const ctx = (patch: Partial<PlanContext>): PlanContext => ({ ...EMPTY_CONTEXT, ...patch });

  it("shows weekday names, the size and the typed amount", () => {
    expect(summarizeContext(ctx({ when: "sunday", size: 6, budgetChf: 50 }))).toEqual(["6 people", "Sunday", "CHF 50 each"]);
  });

  it("prefers the typed amount over the bucket", () => {
    expect(summarizeContext(ctx({ budget: "80", budgetChf: 50 }))).toEqual(["CHF 50 each"]);
    expect(summarizeContext(ctx({ budget: "80" }))).toEqual(["Under CHF 80"]);
  });

  it("says 1 person, but not next to Just me", () => {
    expect(summarizeContext(ctx({ size: 1 }))).toEqual(["1 person"]);
    expect(summarizeContext(ctx({ size: 1, who: "solo" }))).toEqual(["Just me"]);
  });

  it("keeps the when label when the plan is for that day", () => {
    expect(summarizeContext(ctx({ when: "weekend" }), { dayName: "Saturday", now: FRIDAY })).toEqual(["This weekend"]);
    expect(summarizeContext(ctx({ when: "tonight" }), { dayName: "Friday", now: FRIDAY })).toEqual(["Tonight"]);
  });

  it("shows the plan's day when the settings point at another day", () => {
    expect(summarizeContext(ctx({ when: "weekend" }), { dayName: "Sunday", now: FRIDAY })).toEqual(["Sunday"]);
    expect(summarizeContext(ctx({}), { dayName: "Saturday", now: FRIDAY })).toEqual(["Saturday"]);
  });

  it("adds no day when nothing is set and the plan is for today", () => {
    expect(summarizeContext(ctx({}), { dayName: "Friday", now: FRIDAY })).toEqual([]);
  });

  it("lists every part in a fixed order", () => {
    const all = ctx({ who: "friends", size: 3, when: "tomorrow", budget: "30", distance: "10", energy: "3" });
    expect(summarizeContext(all)).toEqual(["Friends", "3 people", "Tomorrow", "Under CHF 30", "Stay in the centre", "Up for anything"]);
  });
});

describe("plan url with a typed amount and weekdays", () => {
  it("round-trips budgetChf as chf and a weekday", () => {
    const context = ctxWith({ when: "sunday", size: 6, budgetChf: 50 });
    expect(planQuery("Brunch", "Zurich", context)).toContain("chf=50");
    const body = fromSearchParams(new URL(toPlanUrl("Brunch", "Zurich", context), "http://x").searchParams);
    expect(body?.context).toEqual(context);
  });

  it.each(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const)("accepts when=%s", (day) => {
    expect(fromSearchParams(new URLSearchParams(`q=Brunch&when=${day}`))?.context.when).toBe(day);
  });

  it("drops a tampered amount and leaves it out when missing", () => {
    expect(fromSearchParams(new URLSearchParams("q=Brunch&chf=0"))?.context).toEqual(EMPTY_CONTEXT);
    expect(fromSearchParams(new URLSearchParams("q=Brunch&chf=5000"))?.context).toEqual(EMPTY_CONTEXT);
    expect(fromSearchParams(new URLSearchParams("q=Brunch&chf=12.5"))?.context).toEqual(EMPTY_CONTEXT);
    expect(fromSearchParams(new URLSearchParams("q=Brunch"))?.context).toEqual(EMPTY_CONTEXT);
    expect(planQuery("Brunch", "Zurich", ctxWith({ budgetChf: null }))).not.toContain("chf");
  });
});

function ctxWith(patch: Partial<PlanContext>): PlanContext {
  return { ...EMPTY_CONTEXT, ...patch };
}

describe("context lines in the planner message", () => {
  const base = {
    request: "Brunch",
    locationLabel: "Zurich",
    todayLabel: "Friday 4 December 2026",
    plannedDayName: "Sunday",
    previous: null,
    previousPlaces: [],
    forecast: null,
    pinned: [],
  };

  it("prints a readable weekday and the typed amount instead of the bucket", () => {
    const text = buildUserMessage({ ...base, context: ctxWith({ when: "sunday", size: 6, budget: "80", budgetChf: 50 }) });
    expect(text).toContain("When: Sunday");
    expect(text).toContain("People: 6");
    expect(text).toContain("Budget: about CHF 50 per person (typed by the user)");
    expect(text).not.toContain("under CHF 80");
  });

  it("prints readable relative days and keeps the bucket without an amount", () => {
    const text = buildUserMessage({ ...base, context: ctxWith({ when: "now", budget: "30" }) });
    expect(text).toContain("When: today");
    expect(text).toContain("Budget: under CHF 30 per person");
    expect(buildUserMessage({ ...base, context: ctxWith({ when: "weekend" }) })).toContain("When: this weekend");
  });
});

describe("withTypedContext", () => {
  const input = { request: "brunch this Sunday for 6, about CHF 50 each", location: "zurich" as const, context: ctxWith({ when: "weekend", size: 2, budget: "80" }) };

  it("merges what the request names into the settings", () => {
    const out = withTypedContext(input, FRIDAY);
    expect(out.context).toEqual({ ...input.context, when: "sunday", size: 6, budgetChf: 50 });
    expect(out).not.toBe(input);
    expect(input.context.when).toBe("weekend");
  });

  it("keeps the settings on a refinement that names nothing", () => {
    const out = withTypedContext({ ...input, request: "make it cheaper", previousSearchId: "00000000-0000-4000-8000-000000000000" }, FRIDAY);
    expect(out.context).toEqual(input.context);
  });

  it("never reads a refinement: the page owns the settings then", () => {
    const action = { ...input, request: "Swap Café Sonntag for something quieter, for 8", previousSearchId: "00000000-0000-4000-8000-000000000000" };
    expect(withTypedContext(action, FRIDAY)).toBe(action);
  });
});

describe("contextForRefinement", () => {
  const settings = ctxWith({ when: "saturday", size: 2 });

  it("reads a typed chat message", () => {
    expect(contextForRefinement(settings, { display: "make it Sunday for 6", request: "make it Sunday for 6", kind: "typed" }, FRIDAY)).toEqual({ ...settings, when: "sunday", size: 6 });
  });

  it("reads only the chosen option of a follow-up answer, not the canned sentence around it", () => {
    const request = 'My answer to "Which day suits you?": Sunday. Update the current plan with this and keep what still fits.';
    expect(contextForRefinement(settings, { display: "Sunday", request, kind: "answer" }, FRIDAY)).toEqual({ ...settings, when: "sunday" });
    expect(contextForRefinement(settings, { display: "Somewhere quiet", request: 'My answer to "Monday or Tuesday?": Somewhere quiet.', kind: "answer" }, FRIDAY)).toBe(settings);
  });

  it("never reads a card action, even with a day in a place name", () => {
    const send = { display: "Swap Café Sonntag", request: "Replace Café Sonntag with another place for 8 people", kind: "action" as const };
    expect(contextForRefinement(settings, send, FRIDAY)).toBe(settings);
  });
});
