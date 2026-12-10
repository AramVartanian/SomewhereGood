/**
 * Cleans what people type into the Mailchimp sign-up before the browser sends it.
 * Mailchimp checks again on its side; this keeps stray markup, control characters and
 * runaway lengths out of the list.
 */

export const NAME_MAX_LENGTH = 50;
export const EMAIL_MAX_LENGTH = 254;

/** Letters (any language), spaces, apostrophes, dots and hyphens. Used as the HTML pattern too. */
export const NAME_PATTERN = "[\\p{L}\\p{M}' .\\-]+";

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;
const MARKUP_CHARS = /[<>"`{}\\]/g;

export function cleanName(value: string): string {
  return value
    .normalize("NFC")
    .replace(CONTROL_CHARS, "")
    .replace(MARKUP_CHARS, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX_LENGTH);
}

export function cleanEmail(value: string): string {
  return value.replace(CONTROL_CHARS, "").replace(/\s+/g, "").toLowerCase().slice(0, EMAIL_MAX_LENGTH);
}

/** Birthday month or day: digits only, at most two. */
export function cleanDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 2);
}
