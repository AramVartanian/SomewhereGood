export interface Feedback {
  /** A real guest's name. */
  name: string;
  age: number | null;
  quote: string;
}

/**
 * Real guest feedback, added only with the person's permission to show their name,
 * age and words. Never fill this with invented quotes.
 */
export const FEEDBACK: readonly Feedback[] = [];

export interface Moment {
  /** The kind of visit, shown as the note's label. */
  label: string;
  /** What a plan for it looks like, in our words, not a customer's. */
  text: string;
}

/** Until there are real quotes, the notes show the kinds of days people plan here. */
const MOMENTS: readonly Moment[] = [
  { label: "Parents in town", text: "Four evenings planned, each one close to the hotel. Fondue on the last night." },
  { label: "Group of six", text: "CHF 50 each, short walks, one table that takes six. Ready to send to the group." },
  { label: "Rainy Saturday", text: "Indoor spots the kids will like, and a warm lunch in between." },
  { label: "Old friends", text: "Drinks, dinner and a late bar, all a few minutes apart." },
];

export type FeedbackShown = { kind: "quotes"; entries: readonly Feedback[] } | { kind: "moments"; entries: readonly Moment[] };

/** Real quotes when there are some; otherwise the planned-day notes, which make no claim about any guest. */
export function feedbackToShow(real: readonly Feedback[]): FeedbackShown {
  return real.length > 0 ? { kind: "quotes", entries: real } : { kind: "moments", entries: MOMENTS };
}
