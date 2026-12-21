import { PERSONAL_FIELDS, TEST_GUEST, type BookingRunMode, type PersonalField } from "@/lib/booking/types";
import type { PersonalKind, SnapshotElement } from "./browser";

/**
 * The safety boundary of the booking agent. Every address and every page
 * action passes through here before the browser is touched, so the rules hold
 * no matter what the model was told by a page.
 */

export const PRACTICE_PATH_PREFIX = "/practice/";

const NAME_TOKENS = ["name", "given-name", "family-name", "additional-name", "honorific-prefix", "honorific-suffix", "nickname"];
const CARD_PREFIX = "cc-";
const PHONE_PREFIX = "tel";
const EMAIL_TOKEN = "email";

/** Only our own origin, and only pages under /practice/. */
export function allowUrl(url: string, origin: string): boolean {
  let target: URL;
  let base: URL;
  try {
    target = new URL(url);
    base = new URL(origin);
  } catch {
    return false;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") return false;
  if (target.username !== "" || target.password !== "") return false;
  return target.origin === base.origin && target.pathname.startsWith(PRACTICE_PATH_PREFIX);
}

function kindFromAutocomplete(autocomplete: string | null): PersonalKind | null {
  const tokens = (autocomplete ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.some((t) => t.startsWith(CARD_PREFIX))) return "card";
  if (tokens.some((t) => NAME_TOKENS.includes(t))) return "name";
  if (tokens.includes(EMAIL_TOKEN)) return "email";
  if (tokens.some((t) => t.startsWith(PHONE_PREFIX))) return "phone";
  return null;
}

function kindFromAttribute(dataPersonal: string | null): PersonalKind | null {
  if (dataPersonal === null) return null;
  const value = dataPersonal.trim().toLowerCase();
  return (PERSONAL_FIELDS as readonly string[]).includes(value) ? (value as PersonalField) : "other";
}

function kindFromType(inputType: string | null): PersonalKind | null {
  if (inputType === "email") return "email";
  if (inputType === "tel") return "phone";
  return null;
}

export interface PersonalSignals {
  /** The data-personal attribute, null when absent. An empty or unknown value still marks the field. */
  dataPersonal: string | null;
  autocomplete: string | null;
  inputType: string | null;
}

/**
 * Reads the personal kind of a field from its markup. When the signals
 * disagree the stricter one wins: card first, then an unknown kind.
 */
export function personalKind(signals: PersonalSignals): PersonalKind | null {
  const kinds = [kindFromAttribute(signals.dataPersonal), kindFromAutocomplete(signals.autocomplete), kindFromType(signals.inputType)].filter(
    (k): k is PersonalKind => k !== null,
  );
  if (kinds.includes("card")) return "card";
  if (kinds.includes("other")) return "other";
  return kinds[0] ?? null;
}

export type GuardAction = { kind: "click" } | { kind: "fill"; value: string } | { kind: "select"; value: string };
export type GuardElement = Pick<SnapshotElement, "personal" | "finalConfirm" | "disabled">;

export type RefusalCode = "disabled" | "personal" | "final_confirm" | "card" | "wrong_value";

export interface Refusal {
  code: RefusalCode;
  /** Short reason, sent back to the model as an error tool result. */
  reason: string;
}

const REASONS: Record<RefusalCode, string> = {
  disabled: "That control is disabled and cannot be used.",
  personal: "Personal details are never entered in this run. Stop at the details step and report.",
  final_confirm: "The final confirm button is never pressed in this run. Report instead.",
  card: "Card details are never entered.",
  wrong_value: "Personal fields only accept the fixed test guest values.",
};

function refuse(code: RefusalCode): Refusal {
  return { code, reason: REASONS[code] };
}

function checkComplete(action: GuardAction, personal: PersonalKind | null): Refusal | null {
  if (personal === null || action.kind === "click") return null;
  if (personal === "card") return refuse("card");
  if (personal === "other" || action.kind === "select") return refuse("personal");
  return action.value === TEST_GUEST[personal] ? null : refuse("wrong_value");
}

function checkStop(action: GuardAction, element: GuardElement): Refusal | null {
  if (action.kind === "click") return element.finalConfirm ? refuse("final_confirm") : null;
  if (element.personal === "card") return refuse("card");
  return element.personal === null ? null : refuse("personal");
}

/** Decides one page action. Null means allowed; anything else is refused and never reaches the browser. */
export function checkAction(action: GuardAction, element: GuardElement, mode: BookingRunMode): Refusal | null {
  if (element.disabled) return refuse("disabled");
  return mode === "stop" ? checkStop(action, element) : checkComplete(action, element.personal);
}

/** Refusals that protected a rule, as opposed to a control that simply was not usable. */
export function isSafetyRefusal(refusal: Refusal): boolean {
  return refusal.code !== "disabled";
}
