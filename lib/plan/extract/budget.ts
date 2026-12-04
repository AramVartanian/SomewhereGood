import { allMatches, COUNT, single, toNumber } from "./numbers";

const MIN_CHF = 1;
const MAX_CHF = 2000;

const AMOUNT = "(\\d{1,4})(?:\\s*(?:-|–|to|bis)\\s*(\\d{1,4}))?";
/** Swiss price ending: "80.-", "80.–", "80.00". */
const SWISS_END = "(?:\\.(?:-|–|00)(?!\\d))?";
const CURRENCY_BEFORE = "(?:chf|sfr\\.?|frs?\\.|francs?)";
const CURRENCY_AFTER = "(?:chf|francs?|franken|sfr|fr\\.|stutz)";

/** Ordered so the more specific reading of the same text wins. */
const AMOUNTS: { pattern: RegExp; bare: boolean }[] = [
  { pattern: new RegExp(`\\b${CURRENCY_BEFORE}\\s*${AMOUNT}${SWISS_END}`), bare: false },
  { pattern: new RegExp(`\\b${AMOUNT}${SWISS_END}\\s*${CURRENCY_AFTER}`), bare: false },
  { pattern: new RegExp(`\\b${AMOUNT}\\.(?:-|–)`), bare: false },
  { pattern: new RegExp(`\\b${AMOUNT}\\b`), bare: true },
];

const FILLER = "(?:\\s*(?:chf|francs?|fr\\.|max\\.?|maximum|or so|ish|tops|or less|at most))*";
const PER_PERSON_STRICT = "(?:per (?:person|head|guest|pax)|a (?:head|person)|pp\\b|p\\. ?p\\.?|pro (?:person|kopf)|/ ?(?:person|head|pp)\\b)";
/** "each" is fine after a currency, but "2 each" alone is too loose. */
const PER_PERSON = new RegExp(`^${FILLER}\\s*(?:each\\b|${PER_PERSON_STRICT})`);
const PER_PERSON_BARE = new RegExp(`^${FILLER}\\s*${PER_PERSON_STRICT}`);
const TOTAL_FOR_COUNT = new RegExp(`^${FILLER}\\s*(?:in )?(?:total )?for (?:the |all )?${COUNT}\\b(?! ?(?:hours?|days?|nights?))`);
const TOTAL = new RegExp(`^${FILLER}\\s*(?:in total|total|altogether|for (?:the )?(?:whole )?(?:group|all of us|everyone|us all))\\b`);

interface Found {
  start: number;
  end: number;
  value: number;
  bare: boolean;
}

function findAmounts(text: string): Found[] {
  const found: Found[] = [];
  for (const { pattern, bare } of AMOUNTS) {
    for (const m of allMatches(text, pattern)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      // A range like "40 to 60" counts as its upper end.
      found.push({ start, end, value: Number(m[2] ?? m[1]), bare });
    }
  }
  return found;
}

function perPerson(text: string, amount: Found, size: number | null): number | null {
  const after = text.slice(amount.end);
  if ((amount.bare ? PER_PERSON_BARE : PER_PERSON).test(after)) return amount.value;
  if (amount.bare) return null;
  const forCount = after.match(TOTAL_FOR_COUNT);
  const people = forCount ? toNumber(forCount[1]) : TOTAL.test(after) ? size : null;
  return people ? Math.round(amount.value / people) : null;
}

/**
 * Amount per person in CHF: only when it says per person, or when it is a
 * total next to a group size ("CHF 300 for 6 of us"). A loose price is skipped.
 */
export function extractBudget(text: string, size: number | null): number | null {
  const values = findAmounts(text)
    .map((a) => perPerson(text, a, size))
    .filter((v): v is number => v !== null && v >= MIN_CHF && v <= MAX_CHF);
  return single(values);
}
