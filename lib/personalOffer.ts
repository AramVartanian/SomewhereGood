/** The personal plan offer: price, outcomes, comparisons and answers to common doubts. */

export const PERSONAL_PRICE_CHF = 39;

export interface Outcome {
  title: string;
  text: string;
}

/** What changes for the host, not a list of features. */
export const OUTCOMES: readonly Outcome[] = [
  { title: "No evening of research", text: "We pick the activities, restaurants and bars for your exact group." },
  { title: "Nobody stands around", text: "An hour-by-hour schedule with the travel time between every stop." },
  { title: "Rain does not ruin it", text: "Every plan comes with a backup for bad weather." },
  { title: "It fits, or we fix it", text: "One round of changes is included." },
];

export interface Anchor {
  label: string;
  value: string;
}

/** Things people already know the cost of, so the plan's price reads in context. Rough Zurich figures. */
export const ANCHORS: readonly Anchor[] = [
  { label: "A private city guide for one day", value: "around CHF 400" },
  { label: "Dinner for two in Zurich", value: "around CHF 150" },
  { label: "One evening of your own searching", value: "about 3 hours" },
];

export interface Objection {
  question: string;
  answer: string;
}

export const OBJECTIONS: readonly Objection[] = [
  {
    question: "Is it worth it?",
    answer: `For CHF ${PERSONAL_PRICE_CHF}, less than a round of drinks for four, you skip the searching and get a plan a person checked stop by stop: opening times, distances and what can be booked.`,
  },
  { question: "Can I get a refund?", answer: "Yes. If the plan does not fit your group, tell us within 7 days and you get your money back." },
  { question: "What if I forget to cancel?", answer: "There is nothing to cancel. You pay once per plan, and nothing renews." },
  { question: "What if our plans change?", answer: "One round of changes is included. Tell us what moved and we adjust the plan." },
];
