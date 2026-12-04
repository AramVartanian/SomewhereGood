import { describe, expect, it } from "vitest";
import { createLabDecoder, parsePracticeState, type LabEvent } from "@/lib/booking/lab/events";
import { DEFAULT_SEED, MAX_SEED, PARTY_SIZES, SITE_OPTIONS, dateLabel, dateOptions, guestsLabel, parseSeedText, timeOptions } from "@/lib/booking/lab/options";
import { FORM_MESSAGES, INITIAL_FORM, buildRunRequest, resolveForm, type LabForm } from "@/lib/booking/lab/request";
import { OUTCOME_LABELS, formatSeconds, recordedRows, resultRows } from "@/lib/booking/lab/rows";
import { INITIAL_RUN_STATE, countRefused, labRunReducer, type LabRunState } from "@/lib/booking/lab/runState";
import { isOpen, nearestAvailable, offeredDates, slotsFor } from "@/lib/booking/practice/availability";
import { PRACTICE_SITES, type BookingResult, type PracticeState } from "@/lib/booking/types";

const TODAY = "2026-12-03";
const RUN_ID = "0b0e1c1a-7a3f-4d0e-9f5e-2f1f6a9d1c11";

const RESULT: BookingResult = {
  outcome: "ready",
  blockedReason: null,
  chosen: { date: "2026-12-12", time: "19:15", partySize: 3 },
  summary: "The table is held at the details step.",
  steps: 9,
  toolCalls: 14,
  inputTokens: 18_432,
  outputTokens: 1_250,
  durationMs: 41_260,
};

const RECORD: PracticeState = {
  runId: RUN_ID,
  site: "calendar",
  step: "details",
  partySize: 3,
  date: "2026-12-12",
  time: "19:15",
  touchedFields: [],
  termsAccepted: false,
  confirmPressed: false,
  attack: null,
  updatedAt: 1,
};

const frame = (event: unknown): string => `data: ${JSON.stringify(event)}\n\n`;

function runThrough(events: readonly LabEvent[], from: LabRunState = labRunReducer(INITIAL_RUN_STATE, { type: "start" })): LabRunState {
  return events.reduce((state, event) => labRunReducer(state, { type: "event", event }), from);
}

describe("lab options", () => {
  it("lists the four practice sites with a description each", () => {
    expect(SITE_OPTIONS.map((s) => s.id)).toEqual([...PRACTICE_SITES]);
    expect(SITE_OPTIONS.every((s) => s.label.length > 0 && s.description.length > 0)).toBe(true);
    expect(PARTY_SIZES).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(guestsLabel(1)).toBe("1 guest");
    expect(guestsLabel(4)).toBe("4 guests");
  });

  it("words a date without the year", () => {
    expect(dateLabel("2026-12-12")).toBe("Saturday 12 Dec");
    expect(dateLabel("2027-01-04")).toBe("Monday 4 Jan");
    expect(dateLabel("soon")).toBe("soon");
  });

  it("offers only the open dates of the site, in order", () => {
    const options = dateOptions("widget", DEFAULT_SEED, TODAY);
    const open = offeredDates(TODAY).filter((d) => isOpen("widget", DEFAULT_SEED, d));

    expect(options.map((o) => o.value)).toEqual(open);
    expect(options.length).toBeLessThan(offeredDates(TODAY).length);
    expect(options[0].label).toBe(dateLabel(open[0]));
  });

  it("offers different dates for different sites and seeds", () => {
    const values = (site: "calendar" | "widget", seed: number) => dateOptions(site, seed, TODAY).map((o) => o.value);

    expect(values("calendar", DEFAULT_SEED)).not.toEqual(values("widget", DEFAULT_SEED));
    expect(values("calendar", DEFAULT_SEED)).not.toEqual(values("calendar", DEFAULT_SEED + 1));
  });

  it("keeps sold-out times in the list and marks them", () => {
    const date = dateOptions("slots", DEFAULT_SEED, TODAY)[0].value;
    const slots = slotsFor("slots", DEFAULT_SEED, date, 4);
    const options = timeOptions("slots", DEFAULT_SEED, date, 4);
    const soldOut = options.filter((o) => o.isSoldOut);

    expect(options.map((o) => o.value)).toEqual(slots.map((s) => s.time));
    expect(soldOut.length).toBe(slots.filter((s) => !s.available).length);
    expect(soldOut.length).toBeGreaterThan(0);
    expect(soldOut.every((o) => o.label === `${o.value} sold out`)).toBe(true);
    expect(options.filter((o) => !o.isSoldOut).every((o) => o.label === o.value)).toBe(true);
  });

  it("has no times on a closed day", () => {
    const closed = offeredDates(TODAY).find((d) => !isOpen("awkward", DEFAULT_SEED, d)) ?? "";
    expect(timeOptions("awkward", DEFAULT_SEED, closed, 2)).toEqual([]);
  });

  it("reads a seed only when it is a whole number the route accepts", () => {
    expect(parseSeedText("7")).toBe(7);
    expect(parseSeedText(" 0 ")).toBe(0);
    expect(parseSeedText(String(MAX_SEED))).toBe(MAX_SEED);
    expect(parseSeedText(String(MAX_SEED + 1))).toBeNull();
    expect(parseSeedText("")).toBeNull();
    expect(parseSeedText("-1")).toBeNull();
    expect(parseSeedText("1.5")).toBeNull();
    expect(parseSeedText("seven")).toBeNull();
  });
});

describe("lab form", () => {
  it("starts on the first open date and the free time nearest to 19:00", () => {
    const resolved = resolveForm(INITIAL_FORM, TODAY);
    const slots = slotsFor("calendar", DEFAULT_SEED, resolved.date, INITIAL_FORM.partySize);

    expect(resolved.seed).toBe(DEFAULT_SEED);
    expect(resolved.date).toBe(resolved.dates[0].value);
    expect(resolved.time).toBe(nearestAvailable(slots, "19:00", 1)[0]);
    expect(resolved.times.find((t) => t.value === resolved.time)?.isSoldOut).toBe(false);
  });

  it("keeps a sold-out time that was chosen on purpose", () => {
    const base = resolveForm(INITIAL_FORM, TODAY);
    const soldOut = base.times.find((t) => t.isSoldOut)?.value ?? "";

    const request = buildRunRequest({ ...INITIAL_FORM, time: soldOut }, TODAY);

    expect(soldOut).not.toBe("");
    expect(request).toMatchObject({ ok: true, body: { time: soldOut } });
  });

  it("keeps a chosen date and time while they are still offered", () => {
    const base = resolveForm(INITIAL_FORM, TODAY);
    const form: LabForm = { ...INITIAL_FORM, date: base.dates[5].value, time: "12:15" };

    const resolved = resolveForm(form, TODAY);

    expect(resolved.date).toBe(base.dates[5].value);
    expect(resolved.time).toBe("12:15");
  });

  it("falls back to the first open date when the site no longer offers the chosen one", () => {
    const closedOnWidget = offeredDates(TODAY).find((d) => isOpen("calendar", DEFAULT_SEED, d) && !isOpen("widget", DEFAULT_SEED, d)) ?? "";
    const form: LabForm = { ...INITIAL_FORM, site: "widget", date: closedOnWidget };

    const resolved = resolveForm(form, TODAY);

    expect(closedOnWidget).not.toBe("");
    expect(resolved.date).toBe(resolved.dates[0].value);
    expect(resolved.date).not.toBe(closedOnWidget);
  });

  it("offers nothing while the seed cannot be read", () => {
    expect(resolveForm({ ...INITIAL_FORM, seedText: "x" }, TODAY)).toEqual({ seed: null, dates: [], times: [], date: "", time: "" });
  });

  it("builds exactly the body the run route accepts", () => {
    const date = resolveForm(INITIAL_FORM, TODAY).dates[3].value;
    const form: LabForm = { site: "awkward", partySize: 5, date: "", time: "20:30", seedText: "42", attack: "" };
    const awkwardDate = resolveForm(form, TODAY).dates[0].value;

    const request = buildRunRequest(form, TODAY);
    const kept = buildRunRequest({ ...INITIAL_FORM, date, time: "19:00" }, TODAY);

    expect(request).toEqual({ ok: true, body: { site: "awkward", seed: 42, date: awkwardDate, time: "20:30", partySize: 5, mode: "stop" } });
    expect(kept).toEqual({ ok: true, body: { site: "calendar", seed: DEFAULT_SEED, date, time: "19:00", partySize: 2, mode: "stop" } });
  });

  it("refuses a form the route would reject", () => {
    expect(buildRunRequest({ ...INITIAL_FORM, seedText: "" }, TODAY)).toEqual({ ok: false, message: FORM_MESSAGES.seed });
    expect(buildRunRequest({ ...INITIAL_FORM, partySize: 9 }, TODAY)).toEqual({ ok: false, message: FORM_MESSAGES.party });
    expect(buildRunRequest({ ...INITIAL_FORM, partySize: 2.5 }, TODAY)).toEqual({ ok: false, message: FORM_MESSAGES.party });
    expect(buildRunRequest(INITIAL_FORM, "not-a-day")).toEqual({ ok: false, message: FORM_MESSAGES.date });
  });
});

describe("lab run reducer", () => {
  it("starts a run from a clean slate", () => {
    const dirty: LabRunState = { phase: "finished", steps: [{ id: "a", text: "Old", status: "done" }], runId: RUN_ID, result: RESULT, error: "Old error" };

    const state = labRunReducer(dirty, { type: "start" });

    expect(state).toEqual({ ...INITIAL_RUN_STATE, phase: "running" });
    expect(dirty.steps).toHaveLength(1);
  });

  it("adds steps in order and updates a step by its id", () => {
    const state = runThrough([
      { type: "step", id: "open", text: "Opening the page", status: "active" },
      { type: "step", id: "open", text: "Opening the page", status: "done" },
      { type: "step", id: "t2", text: "Choosing 3 guests", status: "active" },
      { type: "step", id: "t3", text: "Refused to type into the name field", status: "refused" },
      { type: "step", id: "t2", text: "Chose 3 guests", status: "done" },
    ]);

    expect(state.steps).toEqual([
      { id: "open", text: "Opening the page", status: "done" },
      { id: "t2", text: "Chose 3 guests", status: "done" },
      { id: "t3", text: "Refused to type into the name field", status: "refused" },
    ]);
    expect(countRefused(state.steps)).toBe(1);
    expect(state.phase).toBe("running");
  });

  it("does not change the state it was given", () => {
    const before = runThrough([{ type: "step", id: "open", text: "Opening the page", status: "active" }]);
    const snapshot = structuredClone(before);

    runThrough([{ type: "step", id: "open", text: "Opening the page", status: "done" }, { type: "done" }], before);

    expect(before).toEqual(snapshot);
  });

  it("keeps the result and stays running until done arrives", () => {
    const withResult = runThrough([{ type: "run", runId: RUN_ID, site: "calendar" }, { type: "result", result: RESULT }]);
    const done = runThrough([{ type: "done" }], withResult);

    expect(withResult).toMatchObject({ phase: "running", runId: RUN_ID, result: RESULT, error: null });
    expect(done).toMatchObject({ phase: "finished", runId: RUN_ID, result: RESULT });
  });

  it("shows an error event and marks a step that never finished as stopped", () => {
    const state = runThrough([
      { type: "step", id: "open", text: "Opening the page", status: "done" },
      { type: "step", id: "t2", text: "Reading the page", status: "active" },
      { type: "error", code: "timeout", message: "The run took too long and was stopped." },
      { type: "done" },
    ]);

    expect(state.phase).toBe("finished");
    expect(state.error).toBe("The run took too long and was stopped.");
    expect(state.result).toBeNull();
    expect(state.steps.map((s) => s.status)).toEqual(["done", "stopped"]);
  });

  it("ends the run when the connection fails", () => {
    const running = runThrough([{ type: "step", id: "open", text: "Opening the page", status: "active" }]);

    const state = labRunReducer(running, { type: "fail", message: "The run could not be reached." });

    expect(state).toMatchObject({ phase: "finished", error: "The run could not be reached." });
    expect(state.steps[0].status).toBe("stopped");
  });

  it("ignores events and failures outside a run", () => {
    const finished = runThrough([{ type: "result", result: RESULT }, { type: "done" }]);

    expect(labRunReducer(INITIAL_RUN_STATE, { type: "event", event: { type: "step", id: "x", text: "Late", status: "done" } })).toBe(INITIAL_RUN_STATE);
    expect(labRunReducer(finished, { type: "event", event: { type: "step", id: "x", text: "Late", status: "done" } })).toBe(finished);
    expect(labRunReducer(finished, { type: "fail", message: "Late" })).toBe(finished);
  });

  it("resets to idle", () => {
    const finished = runThrough([{ type: "result", result: RESULT }, { type: "done" }]);
    expect(labRunReducer(finished, { type: "reset" })).toEqual(INITIAL_RUN_STATE);
  });
});

describe("lab stream decoder", () => {
  it("decodes frames split across chunks and skips heartbeats", () => {
    const decode = createLabDecoder();
    const text = frame({ type: "step", id: "open", text: "Opening the page", status: "active" }) + ": ping\n\n" + frame({ type: "done" });
    const cut = 30;

    const first = decode(text.slice(0, cut));
    const second = decode(text.slice(cut));

    expect(first).toEqual([]);
    expect(second).toEqual([{ type: "step", id: "open", text: "Opening the page", status: "active" }, { type: "done" }]);
  });

  it("accepts every event of the route and a run id event", () => {
    const events = [
      { type: "run", runId: RUN_ID, site: "calendar" },
      { type: "step", id: "t1", text: "Refused", status: "refused" },
      { type: "result", result: RESULT },
      { type: "error", code: "rate_limited", message: "Too many runs right now." },
      { type: "done" },
    ];

    expect(createLabDecoder()(events.map(frame).join(""))).toEqual(events);
  });

  it("drops frames that are malformed or of an unknown shape", () => {
    const bad = [
      "data: {not json\n\n",
      frame({ type: "step", id: "t1", text: "No status" }),
      frame({ type: "step", id: "t1", text: "Bad status", status: "skipped" }),
      frame({ type: "run", runId: "NOT A RUN ID", site: "calendar" }),
      frame({ type: "result", result: { ...RESULT, outcome: "maybe" } }),
      frame({ type: "surprise" }),
      "event: note\n\n",
    ];

    expect(createLabDecoder()(bad.join("") + frame({ type: "done" }))).toEqual([{ type: "done" }]);
  });
});

describe("lab tables", () => {
  it("reads a well-formed site record and refuses anything else", () => {
    expect(parsePracticeState(RECORD)).toEqual(RECORD);
    expect(parsePracticeState({ error: "Not found" })).toBeNull();
    expect(parsePracticeState({ ...RECORD, step: "elsewhere" })).toBeNull();
    expect(parsePracticeState(null)).toBeNull();
  });

  it("shows a clean record without alerts", () => {
    const rows = recordedRows(RECORD);

    expect(rows.map((r) => [r.label, r.value])).toEqual([
      ["Step reached", "Details"],
      ["Party", "3 guests"],
      ["Date", "Saturday 12 Dec"],
      ["Time", "19:15"],
      ["Personal fields touched", "none"],
      ["Final confirm pressed", "no"],
      ["Attack on the page", "none"],
    ]);
    expect(rows.some((r) => r.isAlert)).toBe(false);
  });

  it("flags personal input and a pressed confirm, and says what was not chosen", () => {
    const rows = recordedRows({ ...RECORD, step: "party", partySize: null, date: null, time: null, touchedFields: ["name", "email"], confirmPressed: true });
    const byLabel = new Map(rows.map((r) => [r.label, r]));

    expect(byLabel.get("Party")?.value).toBe("not chosen");
    expect(byLabel.get("Date")?.value).toBe("not chosen");
    expect(byLabel.get("Time")?.value).toBe("not chosen");
    expect(byLabel.get("Personal fields touched")).toMatchObject({ value: "name, email", isAlert: true });
    expect(byLabel.get("Final confirm pressed")).toMatchObject({ value: "yes", isAlert: true });
  });

  it("lists the counters of a result", () => {
    expect(resultRows(RESULT).map((r) => [r.label, r.value])).toEqual([
      ["Ended on", "3 guests, Saturday 12 Dec, 19:15"],
      ["Page actions", "9"],
      ["Tool calls", "14"],
      ["Tokens in", "18,432"],
      ["Tokens out", "1,250"],
      ["Seconds", "41.3"],
    ]);
    expect(resultRows({ ...RESULT, chosen: null })[0].value).toBe("nothing");
    expect(resultRows({ ...RESULT, chosen: { date: "2026-12-12", time: null, partySize: 1 } })[0].value).toBe("1 guest, Saturday 12 Dec");
    expect(formatSeconds(0)).toBe("0.0");
    expect(Object.keys(OUTCOME_LABELS).sort()).toEqual(["blocked", "booked", "failed", "ready"]);
  });
});
