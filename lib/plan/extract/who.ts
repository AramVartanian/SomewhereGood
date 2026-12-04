import type { Who } from "../types";
import { COUNT, single } from "./numbers";

const PATTERNS: [RegExp, Who][] = [
  [/\b(?:parents|in-laws|mum and dad|mom and dad|eltern|schwiegereltern)\b/, "parents"],
  [/\b(?:kids?|children|child|toddlers?|little ones|kinder|kindern)\b/, "kids"],
  [
    /\bdate night\b|\b(?:a|first|second|dinner|coffee|lunch|brunch|drinks|romantic|cute|on a) date\b|\banniversary\b|\bmy (?:wife|husband|partner|girlfriend|boyfriend|fianc[ée]e?)\b/,
    "partner",
  ],
  [new RegExp(`\\b(?:friends|mates|buddies|freunden?)\\b|\\b(?:girls|guys)'? ?night\\b|\\b(?:for|with) ${COUNT} (?:girls|guys)\\b`), "friends"],
  [/\b(?:family|familie)\b/, "family"],
  [/\b(?:just me|by myself|on my own|solo)\b/, "solo"],
];

/** Who is coming, only for the plain cases; two different answers mean we skip it. */
export function extractWho(text: string): Who | null {
  const found = PATTERNS.filter(([pattern]) => pattern.test(text)).map(([, who]) => who);
  // "Family with kids" is the kids setting.
  const merged = found.includes("kids") ? found.filter((w) => w !== "family") : found;
  return single(merged);
}
