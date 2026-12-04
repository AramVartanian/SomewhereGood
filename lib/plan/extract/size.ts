import { allMatches, COUNT, single, toNumber } from "./numbers";

const MIN_SIZE = 1;
const MAX_SIZE = 20;

/** After a number, these mean it is a time, a duration, a price, an age or a distance. */
const NOT_PEOPLE =
  "(?!\\s*(?:hours?|hrs?|h\\b|minutes?|mins?\\b|days?|nights?|weeks?|months?|years?|yrs?|y/?o\\b|-?year|o'?clock|am\\b|pm\\b|uhr|stunden?|std\\b|minuten|tagen?\\b|chf|francs?|franken|fr\\b|sfr|bucks|km\\b|m\\b|[:.,]\\d|\\.-|-\\s*\\d|%|each|per\\b|pp\\b|p\\.p|courses?|stops?|drinks?|places?))";

const ADULTS = "(?:adults?|grown-?ups|erwachsene)";
const KIDS = "(?:kids?|children|child|toddlers?|teens?|teenagers|kinder)";
const AND = "\\s*(?:and|&|\\+|,|plus|with|und)\\s*";
const COMPOSITE = [
  new RegExp(`\\b${COUNT} ${ADULTS}${AND}${COUNT} ${KIDS}\\b`),
  new RegExp(`\\b${COUNT} ${KIDS}${AND}${COUNT} ${ADULTS}\\b`),
];

/** Adults named next to a baby or kids without a number: "2 adults and a baby" is not 2, and not plainly 3. */
const ADULTS_WITH_UNCOUNTED = new RegExp(`\\b${COUNT} ${ADULTS}\\b.*\\b(?:baby|babies|infants?|toddlers?|${KIDS})\\b`);

const DIRECT = [
  new RegExp(`\\b(?:for|für) (?:the |all )?${COUNT}\\b${NOT_PEOPLE}`),
  new RegExp(`\\b${COUNT} (?:people|persons?|ppl|guests|pax|personen|leute|gäste|adults|of us)\\b`),
  new RegExp(`\\b(?:group|party|table) of ${COUNT}\\b${NOT_PEOPLE}`),
  new RegExp(`\\bwe(?:'re| are| will be|'ll be| sind) ${COUNT}\\b${NOT_PEOPLE}`),
];

const GERMAN_GROUP: Record<string, number> = { zweit: 2, dritt: 3, viert: 4, "fünft": 5, sechst: 6, siebt: 7, acht: 8 };
const GERMAN = new RegExp(`\\bzu (${Object.keys(GERMAN_GROUP).join("|")})\\b`, "g");

const PARTNER = "(?:wife|husband|partner|girlfriend|boyfriend|fianc[ée]e?)";
const NOT_MORE = "(?!\\s*(?:and|&|\\+|,|with|plus)\\b)";
const COUPLE = [new RegExp(`\\b(?:me|i) and my ${PARTNER}\\b${NOT_MORE}`), new RegExp(`\\bmy ${PARTNER} and (?:i|me)\\b${NOT_MORE}`)];
/** Anyone else named makes "me and my wife" a part of the group, not all of it. */
const OTHER_PEOPLE =
  /\b(?:parents|kids?|children|friends|family|sons?|daughters?|mum|mom|dad|brothers?|sisters?|in-laws|cousins?|guests|colleagues|baby|grandparents|aunt|uncle|people|of us)\b/;
const SOLO = /\b(?:just me|by myself)\b/;

function inRange(n: number | null): n is number {
  return n !== null && n >= MIN_SIZE && n <= MAX_SIZE;
}

/** "for one" only counts at the end of a phrase ("coffee for one"), not in "for one last drink". */
function isLooseOne(text: string, m: RegExpMatchArray): boolean {
  if (m[1] !== "one") return false;
  const after = text.slice((m.index ?? 0) + m[0].length);
  return !/^\s*(?:$|[.,!?;)]|person\b|people\b)/.test(after);
}

function composite(text: string): number[] {
  return COMPOSITE.flatMap((p) => allMatches(text, p)).map((m) => (toNumber(m[1]) ?? 0) + (toNumber(m[2]) ?? 0));
}

function direct(text: string): number[] {
  const counts = DIRECT.flatMap((p) => allMatches(text, p))
    .filter((m) => !isLooseOne(text, m))
    .map((m) => toNumber(m[1]))
    .filter(inRange);
  const german = allMatches(text, GERMAN).map((m) => GERMAN_GROUP[m[1]]);
  return [...counts, ...german];
}

function implied(text: string): number | null {
  if (COUPLE.some((p) => p.test(text)) && !OTHER_PEOPLE.test(text)) return 2;
  if (SOLO.test(text)) return 1;
  return null;
}

/** Group size the text states plainly, or null. */
export function extractSize(text: string): number | null {
  const sums = composite(text);
  if (sums.length) {
    const sum = single(sums);
    return inRange(sum) ? sum : null;
  }
  if (ADULTS_WITH_UNCOUNTED.test(text)) return null;
  const counts = direct(text);
  if (counts.length) return single(counts);
  return implied(text);
}
