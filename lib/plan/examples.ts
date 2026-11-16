import type { IconName } from "./options";

export interface OccasionExample {
  id: string;
  /** Short text on the chip. */
  label: string;
  icon: IconName;
  /** Written into the textarea. Details are read from it by inferContext, like any typed text. */
  sentence: string;
}

export const OCCASION_EXAMPLES: OccasionExample[] = [
  { id: "parents", label: "Parents visiting", icon: "heart-handshake", sentence: "My parents are visiting this weekend" },
  { id: "date", label: "Date night", icon: "heart", sentence: "A date night tomorrow, somewhere romantic" },
  { id: "friends", label: "Night out with friends", icon: "wine", sentence: "A night out with 3 friends tonight" },
  { id: "kids", label: "Day with the kids", icon: "baby", sentence: "A day with the kids on Sunday" },
  { id: "alone", label: "A free afternoon alone", icon: "sofa", sentence: "A free afternoon alone today" },
];

/** True when the text is exactly one of the example sentences (so the chips can stay for trying another). */
export function isExampleText(text: string): boolean {
  const clean = text.trim().toLowerCase();
  return clean !== "" && OCCASION_EXAMPLES.some((e) => e.sentence.toLowerCase() === clean);
}
