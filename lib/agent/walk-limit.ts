/**
 * Walking limits a visitor states in words ("max 5 min walking", "less
 * walking", "we have a stroller"), read without a model call. Only plain
 * statements count; anything unclear is no limit.
 */

/** A walking limit from the request text. */
export type TextWalkLimit = { kind: "minutes"; minutes: number } | { kind: "vague" };
/** What one message says about walking: a limit, that an earlier limit no longer holds, or nothing (null). */
export type StatedWalk = TextWalkLimit | { kind: "withdrawn" } | null;

/** "Short walks" without a number: an estimate above this is clearly beyond it, as for the stay central setting. */
export const VAGUE_WALK_MINUTES = 15;
const MAX_STATED_MINUTES = 60;
/** How far around a number of minutes to look for a word about walking. */
const CONTEXT_CHARS = 30;

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30,
};
const MINUTES = new RegExp(`\\b(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})\\s*-?\\s*(?:mins?|minutes?|minuten)\\b`, "gi");
/** A word that ties minutes to walking. "Between" alone does not: "45 minutes between the museum and dinner" is a gap, not a walk. */
const WALK_WORD = /\b(?:walk\w*|on foot|by foot|stroll\w*|apart|zu fuss|laufen|between (?:the )?(?:stops|places))\b|\bzu fuß/i;
const RIDE_WORD = /\b(?:tram|bus|train|drive|driving|ride|car|taxi|boat)\b/i;
const WITHDRAWN = [
  /\b(?:walking|walks?|longer walks?|the distance|distance)\s+(?:is|are)\s+(?:fine|ok|okay|no problem)\b/i,
  /\b(?:don'?t|do not)\s+mind\s+(?:walking|a walk|the walk|longer walks)\b/i,
  /\bhappy to walk\b/i,
  /\bcan walk (?:more|further|farther|longer)\b/i,
];
const VAGUE = [
  /\b(?:less|little|not much|not too much|minimal|minimum|no long)\s+walk(?:ing|s)?\b/i,
  /\bshort(?:er)?\s+(?:distances?|walks\b|walks? between)/i,
  /\bshorter walks?\b/i,
  /\bcloser together\b/i,
  /\b(?:walks? slowly|slow walker|stroller|pram|buggy|wheelchair)\b/i,
];

function toNumber(raw: string): number {
  return NUMBER_WORDS[raw.toLowerCase()] ?? Number(raw);
}

/** Every number of minutes the text ties to walking, not to a ride. */
function statedMinutes(text: string): number[] {
  return [...text.matchAll(MINUTES)].flatMap((match) => {
    const start = match.index ?? 0;
    const around = text.slice(Math.max(0, start - CONTEXT_CHARS), start + match[0].length + CONTEXT_CHARS);
    const minutes = toNumber(match[1]);
    if (!WALK_WORD.test(around) || RIDE_WORD.test(around) || minutes < 1 || minutes > MAX_STATED_MINUTES) return [];
    return [minutes];
  });
}

/** What one message says about walking. A number wins over a withdrawal, a withdrawal over a vague wish. */
export function walkLimitFromText(text: string): StatedWalk {
  const minutes = statedMinutes(text);
  if (minutes.length > 0) return { kind: "minutes", minutes: Math.min(...minutes) };
  if (WITHDRAWN.some((p) => p.test(text))) return { kind: "withdrawn" };
  if (VAGUE.some((p) => p.test(text))) return { kind: "vague" };
  return null;
}

/** The limit in force: the new message's when it says something about walking, otherwise the earlier one. */
export function walkLimitInForce(earlier: StatedWalk, latest: StatedWalk): TextWalkLimit | null {
  const pick = latest ?? earlier;
  return pick && pick.kind !== "withdrawn" ? pick : null;
}

/** The limit stored with an earlier search; older records without one are read from their request. */
export function storedWalkLimit(stored: { request: string; walkLimit?: TextWalkLimit | null }): StatedWalk {
  return stored.walkLimit !== undefined ? stored.walkLimit : walkLimitFromText(stored.request);
}
