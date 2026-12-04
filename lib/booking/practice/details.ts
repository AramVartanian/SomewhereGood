/** The guest details every practice site asks for, and the checks before a booking is confirmed. */

export const DETAIL_FIELDS = ["name", "email", "phone"] as const;
export type DetailField = (typeof DETAIL_FIELDS)[number];

export type DetailValues = Record<DetailField, string>;
export type DetailErrors = Partial<Record<DetailField, string>>;

export const EMPTY_DETAILS: DetailValues = { name: "", email: "", phone: "" };

const MIN_NAME_LENGTH = 2;
const MIN_PHONE_DIGITS = 7;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_SHAPE = /^[+\d][\d\s()./-]*$/;

function nameError(name: string): string | undefined {
  if (name.trim() === "") return "Enter your name.";
  return name.trim().length < MIN_NAME_LENGTH ? "This name is too short." : undefined;
}

function emailError(email: string): string | undefined {
  if (email.trim() === "") return "Enter your email address.";
  return EMAIL_SHAPE.test(email.trim()) ? undefined : "This email address does not look right.";
}

function phoneError(phone: string): string | undefined {
  const value = phone.trim();
  if (value === "") return "Enter your phone number.";
  const digits = value.replace(/\D/g, "").length;
  return PHONE_SHAPE.test(value) && digits >= MIN_PHONE_DIGITS ? undefined : "This phone number does not look right.";
}

/** One message per field that is missing or malformed; empty when the details can be used. */
export function validateDetails(values: DetailValues): DetailErrors {
  const checks: Record<DetailField, string | undefined> = { name: nameError(values.name), email: emailError(values.email), phone: phoneError(values.phone) };
  return Object.fromEntries(Object.entries(checks).filter(([, message]) => message !== undefined)) as DetailErrors;
}

export function hasErrors(errors: DetailErrors): boolean {
  return Object.keys(errors).length > 0;
}
