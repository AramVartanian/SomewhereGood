import { localDay } from "../day";
import type { Weekday, When } from "../types";
import { single } from "./numbers";

const DAY_PARTS = "morning|afternoon|evening|night|noon|lunch|brunch|dinner|breakfast";
const GERMAN_PARTS = "(?:s|morgen|mittag|nachmittag|abend|nacht)?";

/** Full names, English and German; German compounds like "Sonntagmorgen" count. */
const FULL_NAMES: [RegExp, Weekday][] = [
  [new RegExp(`\\b(?:mondays?|montag${GERMAN_PARTS})\\b`), "monday"],
  [new RegExp(`\\b(?:tuesdays?|dienstag${GERMAN_PARTS})\\b`), "tuesday"],
  [new RegExp(`\\b(?:wednesdays?|mittwoch${GERMAN_PARTS})\\b`), "wednesday"],
  [new RegExp(`\\b(?:thursdays?|donnerstag${GERMAN_PARTS})\\b`), "thursday"],
  // Freitag is also a Zurich bag brand with a flagship tower.
  [new RegExp(`\\b(?:fridays?|freitag${GERMAN_PARTS})\\b(?! (?:store|shop|flagship|tower|bags?)\\b)`), "friday"],
  [new RegExp(`\\b(?:saturdays?|samstag${GERMAN_PARTS}|sonnabend)\\b`), "saturday"],
  [new RegExp(`\\b(?:sundays?|sonntag${GERMAN_PARTS})\\b`), "sunday"],
];

const ABBREVIATIONS: Record<string, Weekday> = {
  mon: "monday",
  tue: "tuesday",
  tues: "tuesday",
  wed: "wednesday",
  weds: "wednesday",
  thu: "thursday",
  thur: "thursday",
  thurs: "thursday",
  fri: "friday",
  sat: "saturday",
  sun: "sunday",
};
const ABBR = `(${Object.keys(ABBREVIATIONS).join("|")})`;
/** "sat" or "sun" alone is too often a normal word: only after on/this/next or before a day part. */
const ABBR_AFTER = new RegExp(`\\b(?:on|this|next|coming) ${ABBR}\\b`, "g");
const ABBR_BEFORE = new RegExp(`\\b${ABBR}\\.? (?:${DAY_PARTS})\\b`, "g");

const TONIGHT = /\b(?:tonight|tonite|this evening|heute ?(?:abend|nacht))\b/;
const TODAY = /\b(?:today|heute|right now|this (?:morning|afternoon))\b/;
const TOMORROW = /\b(?:tomorrow|tmrw)\b/;
/** "morgen" is tomorrow, but also "morning" ("am Morgen", "heute Morgen", "guten Morgen"). No lookbehind: older iOS Safari cannot parse it. */
const MORGEN = /(^|[^a-zäöüß])(morgen)(?![a-zäöüß])/gi;
const MORNING_BEFORE: ReadonlySet<string> = new Set(["am", "the", "guten", "jeden", "heute"]);
const TOMORROW_BEFORE: ReadonlySet<string> = new Set(["für", "bis", "ab"]);
const ENGLISH_WORD = /\b(?:the|and|with|for|at|near|of|to|we|my|please|some|something|want|would|like|dinner|lunch|brunch|breakfast|drinks?|coffee|friends)\b/;
const GERMAN_WORD = /(?:^|\s)(?:essen|gehen|wir|und|ich|mit|bitte|abend|abendessen|zum|zur|ins|nach|ein|eine|etwas|möchten|wollen|trinken|frühstück|mittag|der|die|das|planen|frei)(?=$|[\s.,!?])/;
const WEEKEND = /\b(?:weekend|wochenende)\b/;
const NEXT_WEEKEND = /\bnext (?:weekend|wochenende)\b|\bnächstes wochenende\b/;

function weekdaysIn(text: string): Weekday[] {
  const full = FULL_NAMES.filter(([pattern]) => pattern.test(text)).map(([, day]) => day);
  const short = [...text.matchAll(ABBR_AFTER), ...text.matchAll(ABBR_BEFORE)].map((m) => ABBREVIATIONS[m[1]]);
  return [...full, ...short];
}

function wordBefore(text: string, index: number): string {
  return (text.slice(0, index).trim().split(/\s+/).at(-1) ?? "").toLowerCase().replace(/[^a-zäöüß]/g, "");
}

/**
 * Whether a "morgen" in the text plainly means tomorrow: after für, bis or ab,
 * or "Morgen" opening the text, or in an otherwise German sentence. Never after
 * am, the, guten, jeden or heute, and not in an English sentence. When unsure, no.
 */
function morgenIsTomorrow(cased: string): boolean {
  const lower = cased.toLowerCase();
  const reads = (word: string, index: number, before: string): boolean => {
    if (MORNING_BEFORE.has(before)) return false;
    if (TOMORROW_BEFORE.has(before)) return true;
    if (index === 0 && word === "Morgen") return true;
    return GERMAN_WORD.test(lower) && !ENGLISH_WORD.test(lower);
  };
  return [...cased.matchAll(MORGEN)].some((m) => {
    const index = (m.index ?? 0) + m[1].length;
    return reads(m[2], index, wordBefore(cased, index));
  });
}

function relativeIn(text: string, cased: string): When[] {
  const found: When[] = [];
  if (TONIGHT.test(text)) found.push("tonight");
  // "Today ... tonight" is one evening; "heute abend" is tonight, not today.
  else if (TODAY.test(text)) found.push("now");
  if (TOMORROW.test(text) || morgenIsTomorrow(cased)) found.push("tomorrow");
  return found;
}

/**
 * The day the text names. A named weekday wins over "today" or "tomorrow";
 * two different days, or a weekend next to another day, mean we leave it out.
 * `text` is lower case; `cased` is the same text with its capitals, for "Morgen".
 */
export function extractDay(text: string, now: Date, cased: string = text, timeZone?: string): When | null {
  const weekdays = weekdaysIn(text);
  if (weekdays.length) return single(weekdays);
  const relative = relativeIn(text, cased);
  const weekend = WEEKEND.test(text);
  if (weekend && relative.length) return null;
  if (weekend) {
    // On a Sunday, "this weekend" is today; the weekend setting would mean next Saturday.
    const isSunday = localDay(now, timeZone).jsDay === 0;
    return isSunday && !NEXT_WEEKEND.test(text) ? "now" : "weekend";
  }
  return single(relative);
}
