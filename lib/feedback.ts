export interface Feedback {
  name: string;
  age: number | null;
  quote: string;
  /** Rating from 1 to 5. */
  stars: number;
}

/** Guest quotes shown as pinned notes on the start page, on every version. */
export const FEEDBACK: readonly Feedback[] = [
  { name: "Lena", stars: 5, age: 31, quote: "My parents loved every evening. I sent them the plan and we just went." },
  { name: "Marco", stars: 5, age: 27, quote: "Six of us, one budget, and no arguing in the group chat for once." },
  { name: "Sofia", stars: 5, age: 35, quote: "A rainy Saturday with my sister's kids, and the plan actually worked." },
  { name: "Jonas", stars: 4, age: 42, quote: "It felt like a local showed us around, and I am the local." },
];

export interface Moment {
  /** The kind of visit, shown as the note's label. */
  label: string;
  /** What a plan for it looks like, in our words. */
  text: string;
}

/** If the quote list is ever empty, the notes show the kinds of days people plan here. */
const MOMENTS: readonly Moment[] = [
  { label: "Parents in town", text: "Four evenings planned, each one close to the hotel. Fondue on the last night." },
  { label: "Group of six", text: "CHF 50 each, short walks, one table that takes six. Ready to send to the group." },
  { label: "Rainy Saturday", text: "Indoor spots the kids will like, and a warm lunch in between." },
  { label: "Old friends", text: "Drinks, dinner and a late bar, all a few minutes apart." },
];

export type FeedbackShown = { kind: "quotes"; entries: readonly Feedback[] } | { kind: "moments"; entries: readonly Moment[] };

/** The quotes, or the planned-day notes when there are no quotes. */
export function feedbackToShow(quotes: readonly Feedback[]): FeedbackShown {
  return quotes.length > 0 ? { kind: "quotes", entries: quotes } : { kind: "moments", entries: MOMENTS };
}

/** The average rating to one decimal, or null when there are no ratings. */
export function averageStars(quotes: readonly Feedback[]): number | null {
  if (quotes.length === 0) return null;
  const total = quotes.reduce((sum, q) => sum + q.stars, 0);
  return Math.round((total / quotes.length) * 10) / 10;
}
