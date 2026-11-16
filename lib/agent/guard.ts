/**
 * Last check on text the model wrote, before it is shown, saved or shared.
 * Place facts already come from Google; this covers the free text around them
 * (reply, title, headings, why lines), which a crafted request could try to
 * steer into links, contact details or leaked instructions.
 */

const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/gi;
const DOMAIN_PATTERN = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|ch|net|org|io|co|de|fr|it|es|nl|at|uk|eu|app|dev|xyz|info|biz|me|ly|gg|ru|cn|link|site|online|shop)\b(?:\/\S*)?/gi;
const EMAIL_PATTERN = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;
/** Seven or more digits with phone separators; times like 19:30 and prices stay. */
const PHONE_PATTERN = /\+?\d[\d\s\-()/.]{7,}\d/g;

/** Words that only show up when the model talks about its own setup. */
const INTERNAL_MARKERS = [
  "note_needs",
  "search_places",
  "present_plan",
  "decline_request",
  "user_request",
  "system prompt",
  "my instructions",
  "my rules",
  "cache_control",
];

export function stripEmDashes(text: string): string {
  return text.replace(/\s*—\s*/g, ", ");
}

/** Cleans one piece of model text: no em dashes, links, emails or phone numbers. */
export function cleanText(text: string): string {
  return stripEmDashes(text)
    .replace(URL_PATTERN, "")
    .replace(EMAIL_PATTERN, "")
    .replace(DOMAIN_PATTERN, "")
    .replace(PHONE_PATTERN, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.!?:;])/g, "$1")
    .trim();
}

/** True when the text talks about the planner's own instructions or tools. */
export function leaksInternals(text: string): boolean {
  const lower = text.toLowerCase();
  return INTERNAL_MARKERS.some((m) => lower.includes(m));
}
