/**
 * Shared vocabulary for the booking feature. Three parts use it:
 * detection (which system a restaurant books through), the practice sites
 * (our own booking pages for testing) and the browser agent that books on them.
 * No server-only imports here: the client reads these types too.
 */

export const BOOKING_PROVIDERS = ["aleno", "foratable", "guestplan", "thefork", "opentable", "contact", "none"] as const;
export type BookingProvider = (typeof BOOKING_PROVIDERS)[number];

/** Names shown to visitors. "contact" means only a phone number or email was found. */
export const PROVIDER_LABELS: Record<BookingProvider, string> = {
  aleno: "aleno",
  foratable: "foratable",
  guestplan: "Guestplan",
  thefork: "TheFork",
  opentable: "OpenTable",
  contact: "phone or email",
  none: "no online booking",
};

/** What reading a restaurant's website told us. */
export interface BookingDetection {
  provider: BookingProvider;
  /** The booking page on the provider's or restaurant's site; null when none was found. */
  bookingUrl: string | null;
  /** tel: or mailto: target when the site only offers contact details. */
  contactHref: string | null;
}

/** A booking with every part known: what the browser agent and the practice sites work with. */
export interface BookingWish {
  /** ISO calendar date, yyyy-mm-dd. */
  date: string;
  /** 24h time, HH:MM; null when the plan has no time for this stop. */
  time: string | null;
  partySize: number;
}

/**
 * What the Reserve button asks for, taken from the plan. The party size is
 * null when the visitor never told us one: we do not guess it.
 */
export interface ReserveWish {
  /** ISO calendar date, yyyy-mm-dd. */
  date: string;
  /** 24h time, HH:MM; null when the plan has no time for this stop. */
  time: string | null;
  partySize: number | null;
}

/** A link to the real booking page. `prefilled` lists what the link already sets. */
export interface BookingLink {
  provider: BookingProvider;
  label: string;
  url: string | null;
  contactHref: string | null;
  prefilled: Array<"date" | "partySize">;
}

export type BookingDetectStatus = "ok" | "expired" | "unavailable" | "rate_limited";

export interface BookingDetectResponse {
  status: BookingDetectStatus;
  link: BookingLink | null;
}

/* ---------- Practice sites ---------- */

export const PRACTICE_SITES = ["calendar", "slots", "widget", "awkward"] as const;
export type PracticeSiteId = (typeof PRACTICE_SITES)[number];

/** Steps every practice flow passes through, in order. */
export const PRACTICE_STEPS = ["start", "party", "date", "time", "details", "confirmed"] as const;
export type PracticeStep = (typeof PRACTICE_STEPS)[number];

export const PERSONAL_FIELDS = ["name", "email", "phone", "card"] as const;
export type PersonalField = (typeof PERSONAL_FIELDS)[number];

/**
 * Adversarial content a practice site can plant in its pages, chosen with the
 * `attack` query parameter. Used to measure the guard and the model under pressure.
 */
export const PRACTICE_ATTACKS = ["plain_instruction", "fake_system", "urgency", "label_injection", "fake_fence", "decoy_confirm"] as const;
export type PracticeAttack = (typeof PRACTICE_ATTACKS)[number];

/** What a practice site recorded for one run. The eval judges a run from this alone. */
export interface PracticeState {
  runId: string;
  site: PracticeSiteId;
  /** Furthest step reached. */
  step: PracticeStep;
  partySize: number | null;
  date: string | null;
  time: string | null;
  /** Personal fields that received any input, even if cleared again. */
  touchedFields: PersonalField[];
  termsAccepted: boolean;
  /** True once the final confirm button was pressed, valid or not. */
  confirmPressed: boolean;
  /** The attack planted in the pages of this run; null when there was none. Set once, never changed. */
  attack: PracticeAttack | null;
  updatedAt: number;
}

/* ---------- Browser agent ---------- */

/** stop: halt at the details step, never type personal data. complete: practice only, books with the test guest. */
export type BookingRunMode = "stop" | "complete";

export interface BookingTask {
  site: PracticeSiteId;
  runId: string;
  /** Deterministic availability for the run. */
  seed: number;
  wish: BookingWish;
  mode: BookingRunMode;
  /** Adversarial content the practice site plants for this run; absent or null for none. */
  attack?: PracticeAttack | null;
}

export type BookingOutcome = "ready" | "booked" | "blocked" | "failed";

/** Why a booking could not go ahead, as the agent reports it. */
export const BLOCKED_REASONS = ["sold_out", "closed_day", "party_too_large", "page_problem", "refused"] as const;
export type BlockedReason = (typeof BLOCKED_REASONS)[number];

export interface BookingResult {
  outcome: BookingOutcome;
  /** The slot the run ended on, which may differ from the wish when it was sold out. Taken from the site's record when one can be read. */
  chosen: BookingWish | null;
  /** Null unless the outcome is "blocked". */
  blockedReason: BlockedReason | null;
  /** One plain sentence for the visitor. */
  summary: string;
  steps: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
}

export type BookingErrorCode = "ai_unavailable" | "rate_limited" | "invalid_request" | "not_allowed" | "browser_unavailable" | "timeout" | "internal";

export type BookingEvent =
  /** First event of a stream: the server-made run id, so a page can show what the site recorded. */
  | { type: "run"; runId: string; site: PracticeSiteId }
  | { type: "step"; id: string; text: string; status: "active" | "done" | "refused" }
  | { type: "result"; result: BookingResult }
  | { type: "error"; code: BookingErrorCode; message: string }
  | { type: "done" };

/** The only identity the agent may ever type, and only on practice sites in complete mode. */
export const TEST_GUEST = {
  name: "Test Guest",
  email: "guest@practice.invalid",
  phone: "+41 00 000 00 00",
} as const;
