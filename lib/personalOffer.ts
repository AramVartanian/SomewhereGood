/** The personal plan offer: outcomes and answers to common doubts. People inquire. */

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
  { question: "Who makes the plan?", answer: "Someone from our team who lives in Zurich, by hand, for your group." },
  { question: "Do you book for us?", answer: "Yes. We book what can be booked and tell you what is left to do." },
  { question: "What if our plans change?", answer: "One round of changes is included. Tell us what moved and we adjust the plan." },
];
