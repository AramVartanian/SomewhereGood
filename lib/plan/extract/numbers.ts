/** Shared pieces for reading numbers out of free text. Text is lower case by now. */

export const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/** A small count: one or two digits, or a word from one to twelve. */
export const COUNT = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join("|")})`;

export function toNumber(token: string): number | null {
  if (/^\d+$/.test(token)) return Number(token);
  return NUMBER_WORDS[token] ?? null;
}

/** Lower case, plain apostrophes and single spaces, so the patterns stay simple. */
export function normalize(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’´`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** The one value all readings agree on, or null when there is none or they disagree. */
export function single<T>(values: readonly T[]): T | null {
  const distinct = [...new Set(values)];
  return distinct.length === 1 ? distinct[0] : null;
}

export function allMatches(text: string, pattern: RegExp): RegExpMatchArray[] {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return [...text.matchAll(new RegExp(pattern.source, flags))];
}
