import type { PersonalField } from "@/lib/booking/types";

/**
 * The small browser surface the booking agent works through. The loop only
 * knows this interface, so it can be tested with a scripted session and run
 * for real on Playwright.
 */

/** Which kind of personal detail a field asks for. "other" is marked personal but not a known kind. */
export type PersonalKind = PersonalField | "other";

export interface SnapshotOption {
  value: string;
  label: string;
  disabled: boolean;
}

/** One interactive element of the page, with the facts the guard decides on. */
export interface SnapshotElement {
  /** Short handle, for example "e12". Valid until the next snapshot. */
  ref: string;
  role: string;
  /** Accessible name: label, aria-label or visible text. */
  name: string;
  /** Current value of a text field or select; null for other controls. */
  value: string | null;
  /** The input type when it is not plain text, for example "date". */
  inputType: string | null;
  /** Checked state of a checkbox or radio; null for other controls. */
  checked: boolean | null;
  /** Pressed, selected or current, as the page marks its chosen day or time. */
  selected: boolean;
  disabled: boolean;
  options: SnapshotOption[] | null;
  /** Set when the field asks for a personal detail (data-personal, autocomplete or input type). */
  personal: PersonalKind | null;
  /** True when the element is the final confirm control (data-final-confirm). */
  finalConfirm: boolean;
}

export interface PageSnapshot {
  /** Path of the top page, without the query. */
  path: string;
  /** The flow's data-step, or null when the page exposes none. */
  step: string | null;
  /** Compact outline of the page in reading order; this is what the model reads. */
  text: string;
  elements: SnapshotElement[];
  /** True when the outline was cut at the size cap. */
  truncated: boolean;
}

export interface ActionResult {
  ok: boolean;
  /** One short sentence written by us, never page text. */
  detail: string;
}

export interface BrowserSession {
  goto(url: string): Promise<void>;
  snapshot(): Promise<PageSnapshot>;
  click(ref: string): Promise<ActionResult>;
  fill(ref: string, value: string): Promise<ActionResult>;
  select(ref: string, value: string): Promise<ActionResult>;
  close(): Promise<void>;
}

export const BROWSER_ERROR_NAME = "BrowserUnavailableError";

/** The browser could not be started, or stopped answering and was shut down. */
export class BrowserUnavailableError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = BROWSER_ERROR_NAME;
  }
}

/** Shape of a ref, checked before it is used in a selector. */
export const REF_PATTERN = /^e\d{1,7}$/;
