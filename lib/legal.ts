/**
 * Contact details for the privacy page and About.
 * Somewhere Good is a personal project, so there is no company and no Impressum.
 * The email stays empty until the owner chooses one; until then the pages point to LinkedIn.
 */
export const CONTACT_EMAIL = "";

/** The date the privacy text was last checked against the code. */
export const PRIVACY_LAST_UPDATED = "2026-12-22";

/** The contact email, or null while there is none. */
export function contactEmail(email: string = CONTACT_EMAIL): string | null {
  return email.trim() || null;
}
