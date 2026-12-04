import { describe, expect, it } from "vitest";
import { OCCASION_EXAMPLES } from "@/lib/plan/examples";
import { inferContext, mergeInferred, readContext } from "@/lib/plan/infer";
import { EMPTY_CONTEXT } from "@/lib/plan/url";

describe("inferContext: who", () => {
  it.each([
    ["My parents are visiting", "parents"],
    ["Dinner with mum and dad", "parents"],
    ["Showing my in-laws around", "parents"],
    ["Eltern kommen zu Besuch", "parents"],
    ["Playground then lunch with the kids", "kids"],
    ["Ein Tag mit den Kindern", "kids"],
    ["Sunday with the family", "family"],
    ["Date night somewhere nice", "partner"],
    ["Anniversary dinner with my wife", "partner"],
    ["Drinks with friends", "friends"],
    ["Girls' night out", "friends"],
    ["Abend mit Freunden", "friends"],
    ["A quiet day by myself", "solo"],
    ["Solo trip to the lake", "solo"],
    ["Just me and a good book", "solo"],
  ])("reads %j as %s", (text, who) => {
    expect(inferContext(text).who).toBe(who);
  });

  it("prefers kids when the family has kids", () => {
    expect(inferContext("The whole family with the kids").who).toBe("kids");
  });

  it("infers nothing when two groups conflict", () => {
    expect(inferContext("Dinner with my parents and some friends").who).toBeUndefined();
  });

  it("matches whole words only", () => {
    expect(inferContext("Update the calendar").who).toBeUndefined();
    expect(inferContext("A solomon pastry").who).toBeUndefined();
  });

  it("is not case sensitive", () => {
    expect(inferContext("MY PARENTS are here").who).toBe("parents");
  });
});

describe("inferContext: size", () => {
  it.each([
    ["Date night", 2],
    ["A day by myself", 1],
    ["Drinks with 3 friends", 4],
    ["Drinks with three friends", 4],
    ["We are 4 of us", 4],
    ["Table for 4", 4],
    ["Something for 6 people", 6],
    ["Dinner for 2", 2],
  ])("reads %j as %i", (text, size) => {
    expect(inferContext(text).size).toBe(size);
  });

  it("lets an explicit number beat the group default", () => {
    expect(inferContext("Date night for 4").size).toBe(4);
  });

  it("clamps to 1 through 20", () => {
    expect(inferContext("A party for 50 people").size).toBe(20);
    expect(inferContext("for 0 people").size).toBe(1);
    expect(inferContext("with 30 friends").size).toBe(20);
  });

  it("does not read durations as group sizes", () => {
    expect(inferContext("Something for 3 hours").size).toBeUndefined();
    expect(inferContext("A trip for 2 days").size).toBeUndefined();
  });
});

describe("inferContext: when", () => {
  it.each([
    ["Dinner tonight", "tonight"],
    ["Something this evening", "tonight"],
    ["Heute Abend essen gehen", "tonight"],
    ["Lunch today", "now"],
    ["Something to do right now", "now"],
    ["Coffee this afternoon", "now"],
    ["Brunch tomorrow", "tomorrow"],
    ["Morgen Mittag", "tomorrow"],
    ["This weekend with the family", "weekend"],
    ["Saturday plans", "weekend"],
    ["Ein Wochenende in Zürich", "weekend"],
  ])("reads %j as %s", (text, when) => {
    expect(inferContext(text).when).toBe(when);
  });

  it("prefers tonight over today", () => {
    expect(inferContext("Today is my birthday, dinner tonight").when).toBe("tonight");
  });

  it("infers nothing when two days conflict", () => {
    expect(inferContext("Tomorrow or Saturday").when).toBeUndefined();
  });

  it("infers nothing from a bare time of day", () => {
    expect(inferContext("A night out").when).toBeUndefined();
    expect(inferContext("A lazy afternoon").when).toBeUndefined();
  });
});

describe("inferContext: budget", () => {
  it.each([
    ["Things to do for free", "0"],
    ["Free activities for kids", "0"],
    ["Kostenlos oder gratis", "0"],
    ["Something cheap", "30"],
    ["A low-key dinner", "30"],
    ["Budget of CHF 25", "30"],
    ["Dinner, around 60 francs each", "80"],
    ["Up to 80 CHF", "80"],
    ["CHF 200 per person", "999"],
    ["Something fancy", "999"],
    ["Time to splurge", "999"],
    ["A special occasion", "999"],
  ])("reads %j as %s", (text, budget) => {
    expect(inferContext(text).budget).toBe(budget);
  });

  it("does not read free time as a free budget", () => {
    expect(inferContext("A free afternoon alone").budget).toBeUndefined();
    expect(inferContext("Free time on Sunday").budget).toBeUndefined();
    expect(inferContext("Feel free to surprise me").budget).toBeUndefined();
  });

  it("lets an amount beat a keyword", () => {
    expect(inferContext("Something cheap, max CHF 90").budget).toBe("999");
  });

  it("infers nothing when keywords conflict", () => {
    expect(inferContext("Cheap but fancy").budget).toBeUndefined();
  });
});

describe("inferContext: what it never guesses", () => {
  it("leaves distance and energy alone", () => {
    const inferred = inferContext("A relaxed, energetic day trip far away, tonight with friends");
    expect(Object.keys(inferred)).not.toContain("distance");
    expect(Object.keys(inferred)).not.toContain("energy");
  });

  it("returns an empty object for ambiguous or empty text", () => {
    expect(inferContext("")).toEqual({});
    expect(inferContext("   ")).toEqual({});
    expect(inferContext("Somewhere nice to go")).toEqual({});
  });
});

describe("inferContext: traps that must not guess wrong", () => {
  it.each([
    ["nothing fancy"],
    ["nothing fancy, just a beer with my brother"],
    ["I don't want anything fancy"],
    ["no splurge please"],
    ["without anything special occasion"],
    ["nicht teuer, kein luxury"],
    ["no budget, go all out"],
    ["any budget, we just want good food"],
    ["gluten free dinner for my mum"],
    ["sugar-free bakery and a walk"],
    ["child-free night"],
  ])("infers no budget from %j", (text) => {
    expect(inferContext(text).budget).toBeUndefined();
  });

  it("still reads budget phrases", () => {
    expect(inferContext("we are on a budget").budget).toBe("30");
    expect(inferContext("something budget-friendly").budget).toBe("30");
    expect(inferContext("free entry museums").budget).toBe("0");
  });

  it("does not read prices or head counts as group size", () => {
    expect(inferContext("lunch for 20 francs").size).toBeUndefined();
    expect(inferContext("lunch for 20 CHF").size).toBeUndefined();
    expect(inferContext("dinner for 30 each").size).toBeUndefined();
    expect(inferContext("for 3 adults and 2 kids").size).toBeUndefined();
    expect(inferContext("lunch for 20 francs").budget).toBe("30");
  });

  it("does not read a German greeting as tomorrow", () => {
    expect(inferContext("Guten Morgen! Wir suchen was mit den Kindern").when).toBeUndefined();
    expect(inferContext("Morgen Mittag").when).toBe("tomorrow");
  });

  it("does not make someone else's partner the group", () => {
    expect(inferContext("my sister and her boyfriend are in town")).toEqual({});
    expect(inferContext("dinner with his girlfriend").who).toBeUndefined();
    expect(inferContext("dinner with my girlfriend").who).toBe("partner");
  });

  it("does not read a negated day", () => {
    expect(inferContext("not tonight, tomorrow").when).toBe("tomorrow");
    expect(inferContext("not tomorrow").when).toBeUndefined();
  });

  it("does not read a negated group", () => {
    expect(inferContext("date night, no kids").who).toBe("partner");
    expect(inferContext("dinner without the kids").who).toBeUndefined();
    expect(inferContext("child-free night with my husband").who).toBe("partner");
  });
});

describe("inferContext: a negation or comparison anywhere near a keyword vetoes it", () => {
  it.each([
    ["it doesn't have to be fancy"],
    ["fancy is not needed"],
    ["fancy isn't the point"],
    ["less fancy than last time"],
    ["rather cheap than fancy"],
    ["a treat for the kids"],
    ["ohne luxury"],
  ])("infers no budget from %j", (text) => {
    expect(inferContext(text).budget).toBeUndefined();
  });

  it.each([
    ["free tonight with my partner"],
    ["I'm free on Sunday"],
    ["free tomorrow afternoon"],
    ["we are free this weekend"],
  ])("does not read free time as a free budget: %j", (text) => {
    expect(inferContext(text).budget).toBeUndefined();
  });

  it("still reads a plain free budget", () => {
    expect(inferContext("everything is free on Sunday").budget).toBe("0");
    expect(inferContext("free museums").budget).toBe("0");
  });

  it.each([["child free dinner"], ["kid free evening"], ["family friendly museum"], ["kid-friendly brunch"], ["child friendly cafe"]])(
    "does not take %j as a group",
    (text) => {
      expect(inferContext(text).who).toBeUndefined();
    },
  );

  it.each([["not this weekend, next weekend"], ["next Saturday"], ["next sunday brunch"], ["anything but Saturday"], ["any day except Sunday"]])(
    "infers no day from %j",
    (text) => {
      expect(inferContext(text).when).toBeUndefined();
    },
  );

  it("keeps the day that was asked for after an instead", () => {
    expect(inferContext("tomorrow instead of tonight").when).toBe("tomorrow");
  });

  it("does not make a relative's partner the group", () => {
    expect(inferContext("dinner with my wife's sister").who).toBeUndefined();
    expect(inferContext("my partner's parents are visiting").who).toBe("parents");
    expect(inferContext("save the date: friends from Berlin").who).toBe("friends");
    expect(inferContext("dates and figs at a market").who).toBeUndefined();
  });
});

describe("inferContext: more realistic sentences", () => {
  it("does not take a brother-in-law or an ex as the group", () => {
    expect(inferContext("Dinner at 7 with my brother-in-law").who).toBeUndefined();
    expect(inferContext("Coffee with my ex-girlfriend").who).toBeUndefined();
    expect(inferContext("Show my parents-in-law around").who).toBe("parents");
  });

  it("reads German family words", () => {
    expect(inferContext("Besuch von meiner Mutter").who).toBe("parents");
    expect(inferContext("Am Wochenende kommen meine Schwiegereltern").who).toBe("parents");
  });

  it("does not read free from gluten as a free budget", () => {
    expect(inferContext("Free from gluten, dinner for 4 tomorrow").budget).toBeUndefined();
  });

  it("reads a sentence with several details", () => {
    expect(inferContext("Is there anything free to do with a toddler tomorrow?")).toEqual({ who: "kids", when: "tomorrow", budget: "0" });
    expect(inferContext("We can't do tonight, how about Sunday with the kids")).toEqual({ who: "kids", when: "weekend" });
  });
});

describe("inferContext: last leftovers", () => {
  it.each([["shouldn't be expensive"], ["it didn't need to be fancy"], ["it wouldn’t have to be luxury"]])("treats any n't contraction as a negation: %j", (text) => {
    expect(inferContext(text).budget).toBeUndefined();
  });

  it.each([["the weekend after next"], ["Saturday after next"], ["nächstes Wochenende"], ["übernächstes Wochenende"], ["am nächsten Samstag"]])(
    "infers no day from %j",
    (text) => {
      expect(inferContext(text).when).toBeUndefined();
    },
  );

  it("still reads this weekend", () => {
    expect(inferContext("this weekend").when).toBe("weekend");
  });

  it.each([["for 2-3 hours"], ["lunch for 2 - 3 hours"], ["for 90 minutes"], ["for 3 nights"]])(
    "does not read a duration or range as group size: %j",
    (text) => {
      expect(inferContext(text).size).toBeUndefined();
    },
  );

  it("does not read a range as a group size", () => {
    expect(inferContext("dinner for 4-6").size).toBeUndefined();
    expect(inferContext("dinner for 4 to 6").size).toBeUndefined();
    expect(inferContext("dinner for 4").size).toBe(4);
  });
});

describe("readContext: the keyword rules plus the reader the server applies", () => {
  const FRIDAY = new Date("2026-12-04T10:00:00+01:00");

  it("takes the weekday, size and amount the server will read", () => {
    expect(readContext("brunch this Sunday for 6, about CHF 50 each", FRIDAY)).toEqual({ when: "sunday", size: 6, budgetChf: 50 });
  });

  it("keeps what only the keyword rules read", () => {
    expect(readContext("A night out with 3 friends tonight", FRIDAY)).toEqual({ who: "friends", size: 4, when: "tonight" });
  });

  it("drops the budget bucket when an amount was typed", () => {
    expect(readContext("Dinner for 2 at about CHF 70 each", FRIDAY)).not.toHaveProperty("budget");
  });

  it("reads nothing from empty text", () => {
    expect(readContext("   ", FRIDAY)).toEqual({});
  });
});

describe("mergeInferred", () => {
  const base = { ...EMPTY_CONTEXT };

  it("fills the keys the person has not touched", () => {
    const merged = mergeInferred(base, { who: "parents", when: "weekend" }, new Set());
    expect(merged.who).toBe("parents");
    expect(merged.when).toBe("weekend");
    expect(merged.budget).toBeNull();
  });

  it("never overwrites a touched key, not even a cleared one", () => {
    const chosen = { ...base, who: "friends" as const };
    const cleared = { ...base, when: null };
    const inferred = { who: "parents" as const, when: "weekend" as const };
    expect(mergeInferred(chosen, inferred, new Set(["who"] as const)).who).toBe("friends");
    expect(mergeInferred(cleared, inferred, new Set(["when"] as const)).when).toBeNull();
  });

  it("drops an inferred value once the text stops implying it", () => {
    const manual = { ...base };
    const first = mergeInferred(manual, inferContext("My parents"), new Set());
    const second = mergeInferred(manual, inferContext("My"), new Set());
    expect(first.who).toBe("parents");
    expect(second.who).toBeNull();
  });

  it("returns a new object and leaves its inputs alone", () => {
    const manual = Object.freeze({ ...base });
    const inferred = Object.freeze({ who: "kids" as const });
    const merged = mergeInferred(manual, inferred, new Set());
    expect(merged).not.toBe(manual);
    expect(manual.who).toBeNull();
  });
});

describe("occasion examples", () => {
  it("has 4 or 5 examples with unique ids and no em dashes", () => {
    expect(OCCASION_EXAMPLES.length).toBeGreaterThanOrEqual(4);
    expect(OCCASION_EXAMPLES.length).toBeLessThanOrEqual(5);
    expect(new Set(OCCASION_EXAMPLES.map((e) => e.id)).size).toBe(OCCASION_EXAMPLES.length);
    for (const e of OCCASION_EXAMPLES) expect(e.sentence).not.toMatch(/—/);
  });

  it("reads every example sentence through inferContext", () => {
    const byId = Object.fromEntries(OCCASION_EXAMPLES.map((e) => [e.id, inferContext(e.sentence)]));
    expect(byId.parents).toMatchObject({ who: "parents", when: "weekend" });
    expect(byId.date).toMatchObject({ who: "partner", size: 2 });
    expect(byId.friends).toMatchObject({ who: "friends", size: 4, when: "tonight" });
    expect(byId.kids).toMatchObject({ who: "kids", when: "weekend" });
    expect(byId.alone).toMatchObject({ who: "solo", size: 1 });
    expect(byId.alone.budget).toBeUndefined();
  });
});
