export interface Feedback {
  name: string;
  age: number | null;
  quote: string;
}

/** Real guest feedback, added only with the person's permission to show their name, age and words. */
export const FEEDBACK: readonly Feedback[] = [];

/** Sample quotes for the prototype. Shown on the test links only, never on production. */
const SAMPLE_QUOTES: readonly Feedback[] = [
  { name: "Lena", age: 31, quote: "My parents loved every evening. I sent them the plan and we just went." },
  { name: "Marco", age: 27, quote: "Six of us, one budget, and no arguing in the group chat for once." },
  { name: "Sofia", age: 35, quote: "A rainy Saturday with my sister's kids, and the plan actually worked." },
  { name: "Jonas", age: 42, quote: "It felt like a local showed us around, and I am the local." },
];

export interface Moment {
  /** The kind of visit, shown as the note's label. */
  label: string;
  /** What a plan for it looks like, in our words. */
  text: string;
}

/** On production, until there are real quotes, the notes show the kinds of days people plan here. */
const MOMENTS: readonly Moment[] = [
  { label: "Parents in town", text: "Four evenings planned, each one close to the hotel. Fondue on the last night." },
  { label: "Group of six", text: "CHF 50 each, short walks, one table that takes six. Ready to send to the group." },
  { label: "Rainy Saturday", text: "Indoor spots the kids will like, and a warm lunch in between." },
  { label: "Old friends", text: "Drinks, dinner and a late bar, all a few minutes apart." },
];

export type FeedbackShown = { kind: "quotes"; entries: readonly Feedback[] } | { kind: "moments"; entries: readonly Moment[] };

/** Real quotes first; otherwise sample quotes on the test links and planned-day notes on production. */
export function feedbackToShow(real: readonly Feedback[], { isProduction }: { isProduction: boolean }): FeedbackShown {
  if (real.length > 0) return { kind: "quotes", entries: real };
  return isProduction ? { kind: "moments", entries: MOMENTS } : { kind: "quotes", entries: SAMPLE_QUOTES };
}
