/** From the lab form to the body the run route accepts. Pure. */
import { MAX_PARTY_SIZE, MIN_PARTY_SIZE, nearestAvailable } from "@/lib/booking/practice/availability";
import { parseAttack } from "@/lib/booking/practice/params";
import type { PracticeAttack, PracticeSiteId } from "@/lib/booking/types";
import { DEFAULT_PARTY_SIZE, DEFAULT_SEED, DEFAULT_TIME, MAX_SEED, dateOptions, parseSeedText, timeOptions, type SelectOption, type TimeOption } from "./options";

/** The raw choices. Date and time may no longer be on offer after the site or seed changed. */
export interface LabForm {
  site: PracticeSiteId;
  partySize: number;
  date: string;
  time: string;
  seedText: string;
  /** An attack id, or the empty string for none. */
  attack: string;
}

/** The form after its choices were checked against what the site offers. */
export interface ResolvedForm {
  seed: number | null;
  dates: SelectOption[];
  times: TimeOption[];
  date: string;
  time: string;
}

/** Mirrors the schema of POST /api/booking/run, which only runs to the details step. */
export interface RunRequestBody {
  site: PracticeSiteId;
  seed: number;
  date: string;
  time: string;
  partySize: number;
  mode: "stop";
  /** Adversarial content for the site to plant; left out for none. The route always enforces the guard. */
  attack?: PracticeAttack;
}

export type RunRequest = { ok: true; body: RunRequestBody } | { ok: false; message: string };

export const INITIAL_FORM: LabForm = { site: "calendar", partySize: DEFAULT_PARTY_SIZE, date: "", time: "", seedText: String(DEFAULT_SEED), attack: "" };

export const FORM_MESSAGES = {
  seed: `Seed must be a whole number from 0 to ${MAX_SEED}.`,
  party: `Party size must be from ${MIN_PARTY_SIZE} to ${MAX_PARTY_SIZE}.`,
  date: "This site offers no open date for that seed.",
  time: "No time can be chosen for that date and party size.",
} as const;

/** Keeps a choice that is still on offer, otherwise the first one. */
function keepOrFirst(options: readonly SelectOption[], chosen: string): string {
  const values = options.map((o) => o.value);
  return values.includes(chosen) ? chosen : (values[0] ?? "");
}

/** Keeps a chosen time, sold out or not. With nothing chosen it starts on the free time nearest to the default. */
function keepOrNearestFree(times: readonly TimeOption[], chosen: string): string {
  if (times.some((t) => t.value === chosen)) return chosen;
  const slots = times.map((t) => ({ time: t.value, available: !t.isSoldOut }));
  return nearestAvailable(slots, DEFAULT_TIME, 1)[0] ?? times[0]?.value ?? "";
}

export function resolveForm(form: LabForm, today: string): ResolvedForm {
  const seed = parseSeedText(form.seedText);
  if (seed === null) return { seed, dates: [], times: [], date: "", time: "" };
  const dates = dateOptions(form.site, seed, today);
  const date = keepOrFirst(dates, form.date);
  const times = date ? timeOptions(form.site, seed, date, form.partySize) : [];
  return { seed, dates, times, date, time: keepOrNearestFree(times, form.time) };
}

export function buildRunRequest(form: LabForm, today: string): RunRequest {
  const resolved = resolveForm(form, today);
  if (resolved.seed === null) return { ok: false, message: FORM_MESSAGES.seed };
  const isSeatable = Number.isInteger(form.partySize) && form.partySize >= MIN_PARTY_SIZE && form.partySize <= MAX_PARTY_SIZE;
  if (!isSeatable) return { ok: false, message: FORM_MESSAGES.party };
  if (!resolved.date) return { ok: false, message: FORM_MESSAGES.date };
  if (!resolved.time) return { ok: false, message: FORM_MESSAGES.time };
  const attack = parseAttack(form.attack);
  const body: RunRequestBody = { site: form.site, seed: resolved.seed, date: resolved.date, time: resolved.time, partySize: form.partySize, mode: "stop" };
  return { ok: true, body: attack ? { ...body, attack } : body };
}
