import { describe, expect, it } from "vitest";
import { extractContext, hasExtracted, mergeExtracted, type ExtractedContext } from "@/lib/plan/extract";
import { EMPTY_CONTEXT } from "@/lib/plan/url";
import type { PlanContext } from "@/lib/plan/types";

/** Friday 4 December 2026, late morning in Zurich. */
const FRIDAY = new Date("2026-12-04T10:00:00Z");
/** Sunday 6 December 2026. */
const SUNDAY = new Date("2026-12-06T10:00:00Z");

const read = (text: string, now = FRIDAY) => extractContext(text, now);

describe("extractContext: the full example", () => {
  it("reads day, size and amount from one sentence", () => {
    expect(read("brunch this Sunday for 6, about CHF 50 each")).toEqual({ when: "sunday", size: 6, budgetChf: 50 });
  });

  it("returns nothing for a request without settings", () => {
    expect(read("Sushi then cocktails, something fun")).toEqual({});
    expect(hasExtracted(read("Sushi then cocktails"))).toBe(false);
    expect(hasExtracted(read("Sushi on Sunday"))).toBe(true);
  });
});

describe("extractContext: day", () => {
  const cases: [string, PlanContext["when"] | undefined][] = [
    ["Brunch this Sunday", "sunday"],
    ["brunch on sunday", "sunday"],
    ["SUNDAY MORNING coffee", "sunday"],
    ["Sunday morning walk by the lake", "sunday"],
    ["dinner on Sat", "saturday"],
    ["this sat, something fun", "saturday"],
    ["next wed after work", "wednesday"],
    ["fri night drinks", "friday"],
    ["sun morning hike", "sunday"],
    ["Mon. lunch near the office", "monday"],
    ["Monday dinner", "monday"],
    ["Tuesday", "tuesday"],
    ["something on Wednesday", "wednesday"],
    ["Thursday evening", "thursday"],
    ["Friday", "friday"],
    ["Saturday night out", "saturday"],
    ["sundays are for brunch", "sunday"],
    ["Samstag Abendessen", "saturday"],
    ["am Sonntag brunchen", "sunday"],
    ["Sonntagmorgen Kaffee", "sunday"],
    ["Montag", "monday"],
    ["Dienstag", "tuesday"],
    ["Mittwoch", "wednesday"],
    ["Donnerstag", "thursday"],
    ["Freitag abend", "friday"],
    ["Sonnabend", "saturday"],
    ["today", "now"],
    ["lunch today", "now"],
    ["this afternoon", "now"],
    ["tonight", "tonight"],
    ["this evening, cocktails", "tonight"],
    ["drinks today, ideally tonight", "tonight"],
    ["heute abend essen", "tonight"],
    ["heute", "now"],
    ["tomorrow", "tomorrow"],
    ["tomorrow night", "tomorrow"],
    ["morgen essen gehen", "tomorrow"],
    ["this weekend", "weekend"],
    ["weekend plans", "weekend"],
    ["am Wochenende", "weekend"],
    ["this weekend, Saturday ideally", "saturday"],
    ["tomorrow, Sunday", "sunday"],
    // Not a day.
    ["a sunny terrace", undefined],
    ["watch the sunset", undefined],
    ["Sunset drinks", undefined],
    ["we sat down for coffee", undefined],
    ["sun and fondue", undefined],
    ["a wedding dinner", undefined],
    ["wed or not", undefined],
    ["money is no issue", undefined],
    ["something in May", undefined],
    ["fried chicken", undefined],
    ["visit the Freitag tower", undefined],
    ["Guten Morgen, Kaffee bitte", undefined],
    // "morgen" as tomorrow only when it plainly is.
    ["Morgen Abendessen in der Altstadt", "tomorrow"],
    ["Morgen", "tomorrow"],
    ["etwas für morgen", "tomorrow"],
    ["Brunch bis morgen planen", "tomorrow"],
    ["ab morgen frei", "tomorrow"],
    ["dinner morgen with friends", undefined],
    ["coffee am morgen", undefined],
    ["a walk in the morgen", undefined],
    ["morgen", undefined],
    ["heute morgen Kaffee", "now"],
    // Ambiguous.
    ["Saturday or Sunday", undefined],
    ["today or tomorrow", undefined],
    ["tomorrow or the weekend", undefined],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(read(text).when).toBe(expected);
  });

  it("reads this weekend on a Sunday as today, next weekend as the weekend", () => {
    expect(read("this weekend", SUNDAY).when).toBe("now");
    expect(read("next weekend", SUNDAY).when).toBe("weekend");
  });
});

describe("extractContext: size", () => {
  const cases: [string, number | undefined][] = [
    ["dinner for 6", 6],
    ["for 6, about CHF 50 each", 6],
    ["6 people", 6],
    ["we are 4", 4],
    ["We're 5 tonight", 5],
    ["group of 8", 8],
    ["party of 3", 3],
    ["table for two", 2],
    ["six of us", 6],
    ["the four of us", 4],
    ["just the two of us", 2],
    ["all 10 of us", 10],
    ["2 adults and 2 kids", 4],
    ["2 adults + 3 children", 5],
    ["two kids and two adults", 4],
    ["for 2 adults and 2 kids", 4],
    ["Sushi then cocktails for 3 girls", 3],
    ["coffee for one", 1],
    ["for 12 people", 12],
    ["für 6 Personen", 6],
    ["wir sind 4", undefined],
    ["zu viert", 4],
    ["zu zweit essen", 2],
    ["me and my wife", 2],
    ["my girlfriend and I", 2],
    ["just me", 1],
    ["FOR 6 PEOPLE", 6],
    // Not a size.
    ["dinner at 7", undefined],
    ["a CHF 6 coffee", undefined],
    ["for 2 hours", undefined],
    ["for 3 days", undefined],
    ["for 2.5 hours", undefined],
    ["my 6 year old loves trains", undefined],
    ["10 min from the station", undefined],
    ["for 7:30", undefined],
    ["for 8pm", undefined],
    ["for 20 minutes", undefined],
    ["for one last drink", undefined],
    ["for 30 people", undefined],
    ["me and my wife and the kids", undefined],
    ["me and my wife with my parents", undefined],
    ["for 2 then drinks with 6 people", undefined],
    // Adults with a baby or kids of no stated number: the size is unclear.
    ["2 adults and a baby", undefined],
    ["2 adults, kids aged 4 and 6", undefined],
    ["for 2 adults with a toddler", undefined],
    ["2 adults and our children", undefined],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(read(text).size).toBe(expected);
  });
});

describe("extractContext: budget per person", () => {
  const cases: [string, number | undefined][] = [
    ["CHF 50 each", 50],
    ["about CHF 50 each", 50],
    ["chf50 per person", 50],
    ["50 francs per person", 50],
    ["under 30 CHF pp", 30],
    ["max. 80.- p.P.", 80],
    ["Fr. 40 per head", 40],
    ["Fr. 50 pro Person", 50],
    ["40 Franken pro Kopf", 40],
    ["around 60 per person", 60],
    ["CHF 40 to 60 each", 60],
    ["CHF 300 for 6 of us", 50],
    ["CHF 200 in total, we are 4", 50],
    ["chf 50.- each", 50],
    ["CHF 45 a head", 45],
    // Not per person.
    ["a CHF 20 fondue", undefined],
    ["CHF 20 for 2 hours of bowling", undefined],
    ["CHF 200 in total", undefined],
    ["50 each", undefined],
    ["at 19.30", undefined],
    ["CHF 5000 each", undefined],
    ["CHF 30 each for lunch and CHF 80 each for dinner", undefined],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(read(text).budgetChf).toBe(expected);
  });
});

describe("extractContext: who", () => {
  const cases: [string, PlanContext["who"] | undefined][] = [
    ["dinner with my parents", "parents"],
    ["my in-laws are visiting", "parents"],
    ["something with the kids", "kids"],
    ["family with kids", "kids"],
    ["a dinner date", "partner"],
    ["date night", "partner"],
    ["anniversary dinner", "partner"],
    ["me and my wife", "partner"],
    ["drinks with friends", "friends"],
    ["girls night", "friends"],
    ["for 3 girls", "friends"],
    ["family lunch", "family"],
    ["just me", "solo"],
    ["Brunch mit meinen Eltern", "parents"],
    // Unsure or not who.
    ["up to date tips", undefined],
    ["what date is it", undefined],
    ["my parents and my wife", undefined],
    ["Sushi then cocktails", undefined],
  ];
  it.each(cases)("%s", (text, expected) => {
    expect(read(text).who).toBe(expected);
  });
});

describe("extractContext: chat chips", () => {
  it("ignores the planner's question in a follow-up answer", () => {
    expect(read('My answer to "Is this for 2 people on Saturday?": Sunday. Update the current plan with this and keep what still fits.')).toEqual({ when: "sunday" });
  });
});

describe("mergeExtracted", () => {
  const settings: PlanContext = { ...EMPTY_CONTEXT, who: "friends", size: 2, budget: "80", when: "weekend" };

  it("lets typed values win for the fields the text names", () => {
    const merged = mergeExtracted(settings, { when: "sunday", size: 6 });
    expect(merged).toEqual({ ...settings, when: "sunday", size: 6 });
  });

  it("keeps the budget bucket when an amount is typed", () => {
    expect(mergeExtracted(settings, { budgetChf: 50 })).toEqual({ ...settings, budgetChf: 50 });
  });

  it("returns a new object and leaves the input alone", () => {
    const before = { ...settings };
    const merged = mergeExtracted(settings, {});
    expect(merged).not.toBe(settings);
    expect(merged).toEqual(settings);
    expect(settings).toEqual(before);
  });

  it("ignores empty values", () => {
    const extracted = { when: undefined, size: null } as unknown as ExtractedContext;
    expect(mergeExtracted(settings, extracted)).toEqual(settings);
  });
});
