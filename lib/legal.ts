/**
 * Who runs Somewhere Good, for the privacy page and the Impressum.
 * The owner fills the empty strings in; nothing here is a guess.
 * The Impressum stays unpublished (noindex, not linked) while a required field is empty.
 */
export interface LegalDetails {
  /** Full name of the person or company responsible. */
  name: string;
  /** Postal address as lines, for example "Street 1" and "8001 Zurich". */
  addressLines: readonly string[];
  /** Email for questions about data and for the Impressum. */
  email: string;
  /** Optional: phone number. */
  phone: string;
}

export const LEGAL: LegalDetails = {
  name: "",
  addressLines: [],
  email: "",
  phone: "",
};

/** The date the privacy text was last checked against the code. */
export const PRIVACY_LAST_UPDATED = "2026-12-08";

export type RequiredLegalField = "name" | "address" | "email";

/** Required fields that are still empty. An address counts as filled when it has at least one non-blank line. */
export function missingLegalFields(details: LegalDetails = LEGAL): RequiredLegalField[] {
  const missing: RequiredLegalField[] = [];
  if (!details.name.trim()) missing.push("name");
  if (!details.addressLines.some((line) => line.trim())) missing.push("address");
  if (!details.email.trim()) missing.push("email");
  return missing;
}

/** True when the Impressum can be published and linked. */
export function isImpressumComplete(details: LegalDetails = LEGAL): boolean {
  return missingLegalFields(details).length === 0;
}

/** The contact email for the privacy page, or null while there is none. */
export function contactEmail(details: LegalDetails = LEGAL): string | null {
  return details.email.trim() || null;
}
