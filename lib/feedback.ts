export interface Feedback {
  name: string;
  age: number | null;
  quote: string;
}

/**
 * Real guest feedback, added only with the person's permission to show their name,
 * age and words. Never fill this with invented quotes.
 */
export const FEEDBACK: readonly Feedback[] = [];

/** Layout stand-ins for test links, shown with an "Example" label and obviously placeholder text. */
const EXAMPLES: readonly Feedback[] = [
  { name: "Guest name", age: null, quote: "A short quote from a guest about their plan goes here." },
  { name: "Guest name", age: null, quote: "A second guest quote, one or two sentences long." },
  { name: "Guest name", age: null, quote: "A third guest quote about the places or the day." },
];

export interface FeedbackShown {
  entries: readonly Feedback[];
  isExample: boolean;
}

/**
 * Real feedback when there is some. Until then, test links show labelled examples
 * so the layout can be judged, and production shows nothing.
 */
export function feedbackToShow(real: readonly Feedback[], { isProduction }: { isProduction: boolean }): FeedbackShown {
  if (real.length > 0) return { entries: real, isExample: false };
  return isProduction ? { entries: [], isExample: false } : { entries: EXAMPLES, isExample: true };
}
