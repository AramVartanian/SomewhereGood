/** The personal plan offer: outcomes and answers to common doubts. No price is shown; people inquire. */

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

export interface Objection {
  question: string;
  answer: string;
}

export const OBJECTIONS: readonly Objection[] = [
  {
    question: "Is it worth it?",
    answer: "You skip the searching and get a plan a person checked stop by stop: opening times, distances and what can be booked.",
  },
  {
    question: "What does it cost?",
    answer: "It depends on your group and how many days. Send an inquiry and we tell you before anything starts. Asking is free.",
  },
  { question: "What if I forget to cancel?", answer: "There is nothing to cancel. There is no subscription, and nothing renews." },
  { question: "What if our plans change?", answer: "One round of changes is included. Tell us what moved and we adjust the plan." },
];
