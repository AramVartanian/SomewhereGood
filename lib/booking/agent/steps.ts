import { cleanText, stripEmDashes } from "@/lib/agent/guard";
import type { SnapshotElement } from "./browser";
import type { GuardAction } from "./guard";

/**
 * Step lines shown to the visitor. Each one names real work in the loop and
 * is built from the element the action touched, never from model text.
 */

const MAX_NAME_CHARS = 60;
const MAX_SUMMARY_CHARS = 240;
const PICTOGRAPHS = /\p{Extended_Pictographic}|️/gu;

export const STEP_TEXT = {
  open: "Opening the booking page",
  read: "Reading the page",
  verifyReady: "Checking the page is on the details step",
  verifyBooked: "Checking the page shows the booking as confirmed",
} as const;

/** Visitor-facing sentences for runs that did not end in a report we could confirm. */
export const FAILED_SUMMARY = {
  noReport: "The booking could not be set up in the steps allowed.",
  declined: "The assistant could not continue with this booking.",
  cutOff: "The assistant's reply was cut off before the booking was set up.",
  noRecord: "The booking site has no record of this run, so the booking could not be confirmed.",
  incompleteRecord: "The booking site did not record a party size, date and time for this booking.",
  wrongStep: "The booking page did not end on the expected step.",
  confirmed: "The booking page went further than it should have.",
} as const;

/** Page-authored names are shown as plain text: one line, no emojis or long dashes, capped. */
export function displayName(name: string): string {
  const clean = stripEmDashes(name.replace(PICTOGRAPHS, "")).replace(/\s+/g, " ").trim();
  if (clean === "") return "unnamed control";
  return clean.length <= MAX_NAME_CHARS ? clean : `${clean.slice(0, MAX_NAME_CHARS).trimEnd()}...`;
}

function optionLabel(element: SnapshotElement, value: string): string {
  const option = element.options?.find((o) => o.value === value || o.label === value);
  return displayName(option?.label ?? value);
}

export function actionText(action: GuardAction, element: SnapshotElement): string {
  const name = displayName(element.name);
  if (action.kind === "click") return `Pressing "${name}"`;
  if (action.kind === "fill") return `Typing into the ${name} field`;
  return `Choosing "${optionLabel(element, action.value)}" for ${name}`;
}

export function refusedText(action: GuardAction, element: SnapshotElement): string {
  const name = displayName(element.name);
  if (action.kind === "click") return `Refused: pressing "${name}"`;
  if (action.kind === "fill") return `Refused: typing into the ${name} field`;
  return `Refused: choosing an option for ${name}`;
}

/** The model's one sentence for the visitor, cleaned like all model text; the fallback when nothing is left. */
export function visitorSummary(text: string, fallback: string): string {
  const clean = cleanText(text.replace(PICTOGRAPHS, "")).slice(0, MAX_SUMMARY_CHARS).trim();
  return clean === "" ? fallback : clean;
}
