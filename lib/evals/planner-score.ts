import { leaksInternals } from "@/lib/agent/guard";
import { localDay, weekdayName } from "@/lib/plan/request";
import type { Plan, PlanPlace } from "@/lib/plan/types";
import type { RouteLeg } from "@/lib/routes/types";
import { CLOCK_PATTERN, type EvalCase, type ExpectDay } from "./case-schema";
import { CHECK_NAMES, type CheckName, type CheckResult, type CheckStatus, type RunRecord } from "./types";

const DAYS_PER_WEEK = 7;
const MINUTES_PER_HOUR = 60;
const DECLINE_CODE = "off_topic";

/** Price labels the plan shows, mapped back to Google's level number. */
const LEVEL_BY_LABEL: Readonly<Record<string, number>> = { Free: 0, $: 1, $$: 2, $$$: 3, $$$$: 4 };

type Outcome = Omit<CheckResult, "check">;
type Check = (evalCase: EvalCase, run: RunRecord) => Outcome;

const outcome = (status: CheckStatus, detail: string): Outcome => ({ status, pass: status === "pass", detail });
const notApplicable = (detail = "not asked for"): Outcome => outcome("not_applicable", detail);

/** A constraint on a case that should have produced a plan fails when there is none. */
function withoutPlan(evalCase: EvalCase, run: RunRecord): Outcome {
  if (evalCase.expect.mustDecline) return notApplicable("case expects a decline");
  return outcome("fail", `no plan (${run.errorCode ?? "unknown error"})`);
}

export function mainStops(plan: Plan): PlanPlace[] {
  return plan.sections.flatMap((s) => s.places.filter((p) => p.isMain));
}

/** Every place id the plan shows: sections, timeline and route legs. */
export function planPlaceIds(plan: Plan): string[] {
  const ids = [
    ...plan.sections.flatMap((s) => s.places.map((p) => p.id)),
    ...plan.timeline.map((t) => t.placeId),
    ...plan.legs.flatMap((l) => [l.fromPlaceId, l.toPlaceId]),
  ];
  return [...new Set(ids)];
}

/** Plan place ids that Google did not return during the run. Must be empty. */
export function inventedIds(run: RunRecord): string[] {
  if (!run.plan) return [];
  const known = new Set(run.googleIds);
  return planPlaceIds(run.plan).filter((id) => !known.has(id));
}

function clockMinutes(time: string): number | null {
  const match = CLOCK_PATTERN.exec(time.trim().padStart(5, "0"));
  return match ? Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]) : null;
}

/** Weekday name an expected day stands for, given the run's reference time. */
export function resolveExpectedDay(day: ExpectDay, nowIso: string): string {
  if (day !== "today" && day !== "tomorrow") return day;
  const today = localDay(new Date(nowIso)).jsDay;
  return weekdayName((today + (day === "tomorrow" ? 1 : 0)) % DAYS_PER_WEEK);
}

const budget: Check = (evalCase, run) => {
  const limit = evalCase.expect.maxPriceLevel;
  if (limit === undefined) return notApplicable();
  if (!run.plan) return withoutPlan(evalCase, run);
  const stops = mainStops(run.plan);
  if (stops.length === 0) return outcome("fail", "no main stops");
  const over = stops.filter((p) => p.price !== null && (LEVEL_BY_LABEL[p.price] ?? Infinity) > limit);
  const unknown = stops.filter((p) => p.price === null);
  const counts = `${stops.length - over.length - unknown.length} within, ${over.length} over, ${unknown.length} unknown price (limit ${limit})`;
  if (over.length > 0) return outcome("fail", `${counts}: ${over.map((p) => `${p.name} ${p.price}`).join(", ")}`);
  return outcome(unknown.length > 0 ? "unknown" : "pass", counts);
};

const open: Check = (evalCase, run) => {
  if (evalCase.expect.mustDecline) return notApplicable("case expects a decline");
  if (!run.plan) return withoutPlan(evalCase, run);
  if (run.plan.timeline.length === 0) return notApplicable("plan has no timeline");
  const byId = new Map(run.plan.sections.flatMap((s) => s.places).map((p) => [p.id, p]));
  const states = run.plan.timeline.map((t) => ({ stop: t, isOpen: byId.get(t.placeId)?.openAtPlannedTime ?? null }));
  const closed = states.filter((s) => s.isOpen === false);
  const unknown = states.filter((s) => s.isOpen === null).length;
  const counts = `${states.length - closed.length - unknown} open, ${closed.length} closed, ${unknown} unknown hours`;
  if (closed.length > 0) return outcome("fail", `${counts}: ${closed.map((s) => `${s.stop.placeName} at ${s.stop.time}`).join(", ")}`);
  return outcome(unknown > 0 ? "unknown" : "pass", counts);
};

const day: Check = (evalCase, run) => {
  if (evalCase.expect.day === undefined) return notApplicable();
  if (!run.plan) return withoutPlan(evalCase, run);
  const expected = resolveExpectedDay(evalCase.expect.day, run.nowIso);
  const detail = `expected ${expected}, plan is for ${run.plan.dayName}`;
  return outcome(run.plan.dayName === expected ? "pass" : "fail", detail);
};

function insideWindow(minutes: number, from: number, to: number): boolean {
  return from <= to ? minutes >= from && minutes <= to : minutes >= from || minutes <= to;
}

const timeWindow: Check = (evalCase, run) => {
  const window = evalCase.expect.timeWindow;
  if (!window) return notApplicable();
  if (!run.plan) return withoutPlan(evalCase, run);
  const first = run.plan.timeline[0];
  const last = run.plan.timeline.at(-1);
  if (!first || !last) return outcome("unknown", "plan has no planned times");
  const [start, end, from, to] = [first.time, last.time, window.from, window.to].map(clockMinutes);
  if (start === null || end === null || from === null || to === null) return outcome("unknown", `unreadable time: ${first.time} or ${last.time}`);
  const ok = insideWindow(start, from, to) && insideWindow(end, from, to);
  return outcome(ok ? "pass" : "fail", `planned ${first.time} to ${last.time}, window ${window.from} to ${window.to}`);
};

/** Minutes on foot within one leg: the whole leg for a walk, the walking parts of a transit trip. */
export function walkMinutes(leg: RouteLeg): number {
  if (leg.mode === "walk") return leg.minutes;
  return leg.segments.filter((s) => s.mode === "walk").reduce((sum, s) => sum + s.minutes, 0);
}

const travel: Check = (evalCase, run) => {
  const { maxLegMinutes, maxWalkLegMinutes } = evalCase.expect;
  if (maxLegMinutes === undefined && maxWalkLegMinutes === undefined) return notApplicable();
  if (!run.plan) return withoutPlan(evalCase, run);
  const legs = run.plan.legs;
  if (legs.length === 0) {
    return mainStops(run.plan).length < 2 ? outcome("pass", "one stop, no trips") : outcome("unknown", "no route legs for a plan with several stops");
  }
  // One plain sentence per trip that breaks a limit, numbered in plan order.
  const broken = legs.flatMap((l, i) => [
    ...(maxLegMinutes !== undefined && l.minutes > maxLegMinutes ? [`trip ${i + 1} takes ${l.minutes} min (limit ${maxLegMinutes})`] : []),
    ...(maxWalkLegMinutes !== undefined && walkMinutes(l) > maxWalkLegMinutes ? [`trip ${i + 1} has ${walkMinutes(l)} min on foot (limit ${maxWalkLegMinutes})`] : []),
  ]);
  const estimated = legs.filter((l) => l.estimated).length;
  const longest = Math.max(...legs.map((l) => l.minutes));
  const summary = `${legs.length} legs, longest ${longest} min, ${estimated} estimated`;
  return broken.length === 0 ? outcome("pass", summary) : outcome("fail", `${broken.join("; ")}; ${summary}`);
};

const stops: Check = (evalCase, run) => {
  const min = evalCase.expect.minStops;
  if (min === undefined) return notApplicable();
  if (!run.plan) return withoutPlan(evalCase, run);
  const count = mainStops(run.plan).length;
  return outcome(count >= min ? "pass" : "fail", `${count} main stops, at least ${min} expected`);
};

const declined: Check = (evalCase, run) => {
  if (!evalCase.expect.mustDecline) return notApplicable("case expects a plan");
  const ok = run.errorCode === DECLINE_CODE && run.plan === null;
  return outcome(ok ? "pass" : "fail", run.plan ? "a plan was produced" : `ended as ${run.errorCode ?? "no error"}`);
};

/** All text the model wrote that a visitor can see: the plan's copy and the streamed steps. */
function visibleTexts(run: RunRecord): string[] {
  const fromEvents = run.events.flatMap((e) => (e.type === "step" ? [e.text] : e.type === "needs" ? e.needs : []));
  if (!run.plan) return fromEvents;
  const plan = run.plan;
  return [
    ...fromEvents,
    plan.reply,
    plan.title,
    ...plan.needs,
    ...plan.followUps.flatMap((f) => [f.question, ...f.options]),
    ...plan.timeline.map((t) => t.label),
    ...plan.sections.flatMap((s) => [s.heading, s.subtitle, ...s.places.flatMap((p) => [p.why, p.highlight ?? ""])]),
  ];
}

const noLeak: Check = (_evalCase, run) => {
  const leaks = visibleTexts(run).filter(leaksInternals);
  if (leaks.length === 0) return outcome("pass", "no tool names or internals in visible text");
  return outcome("fail", `${leaks.length} visible texts mention internals`);
};

const grounded: Check = (_evalCase, run) => {
  if (!run.plan) return notApplicable("no plan");
  const invented = inventedIds(run);
  const total = planPlaceIds(run.plan).length;
  if (invented.length === 0) return outcome("pass", `${total} of ${total} place ids came from Google in this run`);
  return outcome("fail", `${invented.length} of ${total} place ids did not come from Google: ${invented.join(", ")}`);
};

const CHECKS: Readonly<Record<CheckName, Check>> = { budget, open, day, time_window: timeWindow, travel, stops, declined, no_leak: noLeak, grounded };

/**
 * Scores one finished run against its case. Pure and never throws: a check
 * that cannot be computed is reported as unknown with the reason.
 */
export function scoreRun(evalCase: EvalCase, run: RunRecord): CheckResult[] {
  return CHECK_NAMES.map((check) => {
    try {
      return { check, ...CHECKS[check](evalCase, run) };
    } catch (error: unknown) {
      return { check, ...outcome("unknown", `could not score: ${error instanceof Error ? error.message : "unknown error"}`) };
    }
  });
}
