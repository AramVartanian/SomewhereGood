/** Class names a practice site hands to the shared pieces, so each site keeps its own look. */
export interface PracticeTheme {
  heading: string;
  subheading: string;
  muted: string;
  label: string;
  input: string;
  error: string;
  primary: string;
  secondary: string;
  slot: string;
  slotSelected: string;
  slotSoldOut: string;
  summary: string;
}

export const guestsLabel = (partySize: number): string => (partySize === 1 ? "1 guest" : `${partySize} guests`);
