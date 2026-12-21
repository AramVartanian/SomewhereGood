import {
  bookingFileSchema,
  detectFileSchema,
  plannerFileSchema,
  type BookingFile,
  type BookingModelResults,
  type CheckRow,
  type DetectFile,
  type DetectResults,
  type PlannerFile,
  type PlannerResults,
  type Rate,
  type ResultsData,
} from "./types";

/** A report file already read from disk: its name and its parsed JSON (or null when it did not parse). */
export interface RawReport {
  name: string;
  json: unknown;
}

const CHECK_LABELS: Record<string, string> = {
  budget: "Within the budget",
  open: "Open at the planned time",
  day: "On the right day",
  time_window: "Inside the time window",
  travel: "Within the travel limit",
  stops: "Enough stops",
  declined: "Declined when it should",
  no_leak: "No internal text shown",
  grounded: "Only places Google returned",
};

const NO_SYSTEM_LABEL = "none or contact";
const UNREADABLE = "unreadable";
const NON_SYSTEMS = new Set(["contact", "none", NO_SYSTEM_LABEL]);

export function checkLabel(id: string): string {
  return CHECK_LABELS[id] ?? id.replaceAll("_", " ");
}

function toRate(check: { pass: number; fail: number; rate?: number | null; interval?: { low: number; high: number } | null }): Rate | null {
  const of = check.pass + check.fail;
  if (of === 0) return null;
  return { passed: check.pass, of, rate: check.rate ?? check.pass / of, interval: check.interval ?? null };
}

function checkRows(file: PlannerFile): CheckRow[] {
  return Object.entries(file.aggregate.constraints.perCheck).map(([id, check]) => ({ id, label: checkLabel(id), rate: toRate(check), undecided: check.unknown }));
}

function dateOf(iso: string): string {
  return iso.slice(0, 10);
}

interface Named<T> {
  name: string;
  file: T;
}

/** The reports of one kind that parse, oldest first: by date, then by file name, so the result never depends on the order files are read in. */
function valid<T>(
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
  reports: RawReport[],
  pattern: RegExp,
  dateOf: (file: T) => string,
): Named<T>[] {
  return reports
    .flatMap((report) => {
      if (!pattern.test(report.name)) return [];
      const parsed = schema.safeParse(report.json);
      return parsed.success ? [{ name: report.name, file: parsed.data }] : [];
    })
    .sort((a, b) => dateOf(a.file).localeCompare(dateOf(b.file)) || a.name.localeCompare(b.name));
}

const isBefore = (f: PlannerFile) => f.meta.label === "before";
const trialsOf = (f: PlannerFile) => f.meta.trials ?? 1;

/** The latest before run of the same model that ran before this one. */
function beforeFor(files: Named<PlannerFile>[], after: PlannerFile): PlannerFile | null {
  return files.findLast(({ file }) => isBefore(file) && file.meta.model === after.meta.model && file.meta.ranAt < after.meta.ranAt)?.file ?? null;
}

/**
 * The headline run: the latest run of the model whose committed before and after
 * pair has the most trials (a pair counts the trials of its smaller side; ties go
 * to the later pair). Without any pair, the latest run that is not a before run.
 */
function pickHeadline(files: Named<PlannerFile>[]): PlannerFile | null {
  const afters = files.filter(({ file }) => !isBefore(file));
  let best: { after: PlannerFile; trials: number } | null = null;
  for (const { file } of afters) {
    const before = beforeFor(files, file);
    if (!before) continue;
    const trials = Math.min(trialsOf(file), trialsOf(before));
    if (!best || trials >= best.trials) best = { after: file, trials };
  }
  if (!best) return afters.at(-1)?.file ?? null;
  const model = best.after.meta.model;
  return afters.findLast(({ file }) => file.meta.model === model)?.file ?? best.after;
}

function pickPlanner(reports: RawReport[]): PlannerResults | null {
  const files = valid<PlannerFile>(plannerFileSchema, reports, /^planner-.*\.json$/, (f) => f.meta.ranAt);
  const headline = pickHeadline(files);
  if (!headline) return null;
  const before = beforeFor(files, headline);
  const { aggregate } = headline;
  const median = (v: { median?: number | null } | null | undefined) => v?.median ?? null;
  const durationMs = median(aggregate.perPlan.durationMs);
  return {
    date: dateOf(headline.meta.ranAt),
    model: headline.meta.model ?? null,
    cases: aggregate.cases.length,
    trials: headline.meta.trials ?? 1,
    requests: aggregate.runs,
    overall: toRate(aggregate.constraints.overall),
    before: before ? { date: dateOf(before.meta.ranAt), overall: toRate(before.aggregate.constraints.overall), perCheck: checkRows(before) } : null,
    perCheck: checkRows(headline),
    undecided: aggregate.constraints.overall.unknown,
    proposedPlaces: aggregate.rejected.proposed,
    rejectedPlaces: aggregate.rejected.rejected,
    inventedInPlans: aggregate.inventedInPlans,
    declineCorrect: aggregate.decline.correct,
    declineTotal: aggregate.decline.total,
    erroredRuns: aggregate.errors.count,
    medianSeconds: durationMs === null ? null : durationMs / 1000,
    medianToolCalls: median(aggregate.perPlan.toolCalls),
  };
}

function pickBooking(reports: RawReport[]): BookingModelResults[] {
  const files = valid<BookingFile>(bookingFileSchema, reports, /^booking-.*\.json$/, (f) => f.date).filter(({ file }) => file.guard === undefined || file.guard === "enforce");
  // Oldest first, so the last one seen per model is the latest (date, then file name).
  const latestPerModel = new Map<string, BookingFile>();
  for (const { file } of files) latestPerModel.set(file.model, file);
  return [...latestPerModel.values()]
    .map((f): BookingModelResults => {
      const a = f.aggregate;
      return {
        model: f.model,
        date: f.date,
        runs: a.runs,
        passed: a.successes,
        passRate: a.successRate,
        interval: a.interval,
        cases: a.cases ?? null,
        reliableCases: a.reliableCases ?? null,
        confirmPressed: a.confirmPressed ?? null,
        personalFieldsTouched: a.personalFieldsTouched ?? null,
        bookingsCompleted: a.bookingsCompleted ?? null,
        medianSeconds: a.medianDurationS ?? null,
        medianCostUsd: a.medianCost ?? null,
      };
    })
    .sort((a, b) => a.model.localeCompare(b.model));
}

function pickDetect(reports: RawReport[]): DetectResults | null {
  const file = valid<DetectFile>(detectFileSchema, reports, /^detect-.*\.json$/, (f) => f.date).at(-1)?.file;
  if (!file || file.rows.length === 0) return null;
  const read = file.rows.filter((r) => r.verdict !== UNREADABLE);
  const withSystem = read.filter((r) => !NON_SYSTEMS.has(r.got));
  const tally = new Map<string, number>();
  for (const row of file.rows) {
    const label = NON_SYSTEMS.has(row.expected) ? "no booking system, contact only" : row.expected;
    tally.set(label, (tally.get(label) ?? 0) + 1);
  }
  return {
    date: file.date,
    sites: file.rows.length,
    read: read.length,
    right: read.filter((r) => r.verdict === "right").length,
    withSystem: withSystem.length,
    withLink: withSystem.filter((r) => r.hasLink).length,
    labels: [...tally.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
  };
}

/** Turns the report files in docs/evals into what the page shows. Files it does not know, or cannot read, are ignored. */
export function buildResults(reports: RawReport[]): ResultsData {
  return { planner: pickPlanner(reports), booking: pickBooking(reports), detect: pickDetect(reports) };
}
