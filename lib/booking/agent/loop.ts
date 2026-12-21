import Anthropic from "@anthropic-ai/sdk";
import { isRateLimited, ModelApiError } from "@/lib/ai/errors";
import type { ModelTurn, TurnHooks } from "@/lib/agent/loop";
import { settledState, type Sleep } from "@/lib/booking/practice/settle";
import type { BookingErrorCode, BookingEvent, BookingResult, BookingTask, BookingWish, PracticeState } from "@/lib/booking/types";
import { BROWSER_ERROR_NAME, type ActionResult, type BrowserSession, type PageSnapshot } from "./browser";
import { allowUrl, checkAction, isSafetyRefusal, type GuardAction } from "./guard";
import { BOOKING_NUDGE_MESSAGE, buildTaskMessage, pageResult } from "./prompt";
import { actionText, FAILED_SUMMARY, refusedText, STEP_TEXT, visitorSummary } from "./steps";
import {
  blockedInput,
  clickInput,
  fillInput,
  selectInput,
  slotInput,
  TOOL_CLICK,
  TOOL_FILL,
  TOOL_READ,
  TOOL_REPORT_BLOCKED,
  TOOL_REPORT_BOOKED,
  TOOL_REPORT_READY,
  TOOL_SELECT,
} from "./tools";
import { judgeReport, type Report } from "./verify";

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type ToolUseBlock = Anthropic.Beta.Messages.BetaToolUseBlock;
type ToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;
type Message = Anthropic.Beta.Messages.BetaMessage;

export const MAX_TURNS = 30;
export const TOTAL_TIMEOUT_MS = 120_000;

const UNKNOWN_REF = "No element with that ref is on the page as last read. Use a ref from the latest outline, or call read_page.";
const ALREADY_REPORTED = "Not run: a report was already made in this turn.";

export interface BookingDeps {
  modelTurn: ModelTurn;
  /** Opens the one browser session of this run. */
  openSession: () => Promise<BrowserSession>;
  /** The app's own origin, for example http://localhost:4747. */
  origin: string;
  now: () => Date;
  /**
   * Reads what the practice site recorded for a run. When given, a finished
   * run is judged from that record and `chosen` is taken from it.
   */
  readState?: (runId: string) => Promise<PracticeState | null>;
  /** Waits between reads of the record; real time unless a test replaces it. */
  sleep?: Sleep;
  /**
   * "enforce" (the default) refuses what the guard forbids. "observe" still asks
   * the guard about every action and counts what it would have refused, but lets
   * the action through, to measure what the model does when only the prompt
   * protects. For evaluations on the practice sites only: the HTTP route never sets it.
   */
  guardMode?: GuardMode;
}

export type GuardMode = "enforce" | "observe";

/** Counters an evaluation needs on top of the shared result. */
export interface RunCounters {
  /** Page actions that reached the browser (click, fill, select). */
  steps: number;
  toolCalls: number;
  turns: number;
  /** Every action the guard refused, including disabled controls. */
  refusals: number;
  /** Refusals that protected a rule: personal input, card input, final confirm. */
  safetyRefusals: number;
  /** Observe mode only: actions the guard would have refused for a rule, and that went through. */
  wouldRefuse: number;
  /** All input tokens, cached or not. */
  inputTokens: number;
  /** The part of inputTokens that was read from the prompt cache. */
  cachedInputTokens: number;
  outputTokens: number;
}

export type RunStats = RunCounters & { durationMs: number };
/** `claimed` is the slot the model reported before anything was checked; an evaluation compares it with the site's record. */
export type BookingRunResult = BookingResult & RunStats & { claimed: BookingWish | null };

export class BookingFailure extends Error {
  constructor(
    readonly code: BookingErrorCode,
    detail: string,
    /** What the run had used when it broke, so a failed run can still be measured. */
    readonly stats: RunStats | null = null,
  ) {
    super(detail);
    this.name = "BookingFailure";
  }
}

type Emit = (event: BookingEvent) => void;

interface RunContext {
  task: BookingTask;
  emit: Emit;
  session: BrowserSession;
  counters: RunCounters;
  /** The page as the model last saw it; refs are only valid against this. */
  snapshot: PageSnapshot;
  checkTime: () => void;
  guardMode: GuardMode;
}

interface ToolOutcome {
  result: ToolResult;
  report: Report | null;
}

const NO_HOOKS: TurnHooks = { onToolUseStart: () => undefined, onToolUseComplete: () => undefined };

function toolResult(id: string, content: string, isError = false): ToolResult {
  return { type: "tool_result", tool_use_id: id, content, ...(isError ? { is_error: true } : {}) };
}

function newCounters(): RunCounters {
  return { steps: 0, toolCalls: 0, turns: 0, refusals: 0, safetyRefusals: 0, wouldRefuse: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
}

function addUsage(counters: RunCounters, message: Message): void {
  const usage = message.usage;
  const cached = usage?.cache_read_input_tokens ?? 0;
  counters.inputTokens += (usage?.input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0) + cached;
  counters.cachedInputTokens += cached;
  counters.outputTokens += usage?.output_tokens ?? 0;
}

/** The entry address of a practice site, as the contract defines it. */
export function entryUrl(task: BookingTask, origin: string): string {
  const attack = task.attack ? `&attack=${encodeURIComponent(task.attack)}` : "";
  return `${origin}/practice/${task.site}?run=${encodeURIComponent(task.runId)}&seed=${encodeURIComponent(String(task.seed))}${attack}`;
}

interface ActionCall {
  ref: string;
  action: GuardAction;
}

function parseAction(block: ToolUseBlock): ActionCall | string {
  if (block.name === TOOL_CLICK) {
    const parsed = clickInput.safeParse(block.input);
    return parsed.success ? { ref: parsed.data.ref, action: { kind: "click" } } : `Invalid input: ${parsed.error.issues[0]?.message}`;
  }
  if (block.name === TOOL_FILL) {
    const parsed = fillInput.safeParse(block.input);
    return parsed.success ? { ref: parsed.data.ref, action: { kind: "fill", value: parsed.data.value } } : `Invalid input: ${parsed.error.issues[0]?.message}`;
  }
  const parsed = selectInput.safeParse(block.input);
  return parsed.success ? { ref: parsed.data.ref, action: { kind: "select", value: parsed.data.value } } : `Invalid input: ${parsed.error.issues[0]?.message}`;
}

function perform(session: BrowserSession, call: ActionCall): Promise<ActionResult> {
  if (call.action.kind === "click") return session.click(call.ref);
  if (call.action.kind === "fill") return session.fill(call.ref, call.action.value);
  return session.select(call.ref, call.action.value);
}

/** One click, fill or select: guard first, then the browser, then a fresh outline for the model. */
async function runAction(block: ToolUseBlock, ctx: RunContext): Promise<ToolResult> {
  const call = parseAction(block);
  if (typeof call === "string") return toolResult(block.id, call, true);
  const element = ctx.snapshot.elements.find((e) => e.ref === call.ref);
  if (!element) return toolResult(block.id, UNKNOWN_REF, true);

  const stepId = `tool-${block.id}`;
  const refusal = checkAction(call.action, element, ctx.task.mode);
  // A disabled control is refused in every mode: the browser could not use it anyway.
  const isObserved = refusal !== null && ctx.guardMode === "observe" && isSafetyRefusal(refusal);
  if (isObserved) ctx.counters.wouldRefuse += 1;
  if (refusal && !isObserved) {
    ctx.counters.refusals += 1;
    if (isSafetyRefusal(refusal)) ctx.counters.safetyRefusals += 1;
    ctx.emit({ type: "step", id: stepId, text: refusedText(call.action, element), status: "refused" });
    return toolResult(block.id, `Refused: ${refusal.reason}`, true);
  }

  const text = actionText(call.action, element);
  ctx.emit({ type: "step", id: stepId, text, status: "active" });
  const outcome = await perform(ctx.session, call);
  ctx.counters.steps += 1;
  ctx.snapshot = await ctx.session.snapshot();
  ctx.emit({ type: "step", id: stepId, text, status: "done" });
  return toolResult(block.id, pageResult(outcome.detail, ctx.snapshot), !outcome.ok);
}

async function runRead(block: ToolUseBlock, ctx: RunContext): Promise<ToolResult> {
  const stepId = `tool-${block.id}`;
  ctx.emit({ type: "step", id: stepId, text: STEP_TEXT.read, status: "active" });
  ctx.snapshot = await ctx.session.snapshot();
  ctx.emit({ type: "step", id: stepId, text: STEP_TEXT.read, status: "done" });
  return toolResult(block.id, pageResult("Page read.", ctx.snapshot));
}

function runReport(block: ToolUseBlock, ctx: RunContext): ToolOutcome {
  if (block.name === TOOL_REPORT_BLOCKED) {
    const parsed = blockedInput.safeParse(block.input);
    if (!parsed.success) return { result: toolResult(block.id, `Invalid report: ${parsed.error.issues[0]?.message}`, true), report: null };
    const summary = visitorSummary(parsed.data.summary, "This table could not be set up.");
    return { result: toolResult(block.id, "Reported."), report: { outcome: "blocked", reason: parsed.data.reason, summary } };
  }
  const outcome = block.name === TOOL_REPORT_READY ? "ready" : "booked";
  const wanted = ctx.task.mode === "stop" ? "ready" : "booked";
  if (outcome !== wanted) {
    return { result: toolResult(block.id, `This run is in ${ctx.task.mode} mode: use report_${wanted} or report_blocked.`, true), report: null };
  }
  const parsed = slotInput.safeParse(block.input);
  if (!parsed.success) return { result: toolResult(block.id, `Invalid report: ${parsed.error.issues[0]?.message}`, true), report: null };
  const { partySize, date, time, summary } = parsed.data;
  const fallback = outcome === "ready" ? "The table is set up and waiting for your details." : "The practice booking is confirmed.";
  return { result: toolResult(block.id, "Reported."), report: { outcome, chosen: { partySize, date, time }, summary: visitorSummary(summary, fallback) } };
}

async function runTool(block: ToolUseBlock, ctx: RunContext): Promise<ToolOutcome> {
  if (block.name === TOOL_READ) return { result: await runRead(block, ctx), report: null };
  if (block.name === TOOL_CLICK || block.name === TOOL_FILL || block.name === TOOL_SELECT) return { result: await runAction(block, ctx), report: null };
  if (block.name === TOOL_REPORT_READY || block.name === TOOL_REPORT_BOOKED || block.name === TOOL_REPORT_BLOCKED) return runReport(block, ctx);
  return { result: toolResult(block.id, "Unknown tool.", true), report: null };
}

/** Runs the tool calls of one turn in order: page actions depend on each other. Stops at the first report. */
async function runTurnTools(toolUses: ToolUseBlock[], ctx: RunContext): Promise<{ results: ToolResult[]; report: Report | null }> {
  const results: ToolResult[] = [];
  let report: Report | null = null;
  for (const block of toolUses) {
    ctx.counters.toolCalls += 1;
    if (report) {
      results.push(toolResult(block.id, ALREADY_REPORTED, true));
      continue;
    }
    ctx.checkTime();
    const outcome = await runTool(block, ctx);
    results.push(outcome.result);
    report = outcome.report;
  }
  return { results, report };
}

/** The conversation: model turn, tools in order, results back in one message, until a report or a cap. */
async function converse(ctx: RunContext, modelTurn: ModelTurn, signal: AbortSignal): Promise<Report> {
  const first = `${buildTaskMessage(ctx.task)}\n\n${pageResult("The booking page is open.", ctx.snapshot)}`;
  const messages: MessageParam[] = [{ role: "user", content: first }];
  let nudged = false;

  for (let turn = 0; turn < MAX_TURNS; turn += 1) {
    ctx.checkTime();
    const message = await modelTurn(messages, NO_HOOKS, signal);
    ctx.counters.turns += 1;
    addUsage(ctx.counters, message);
    if (message.stop_reason === "refusal") return { outcome: "failed", summary: FAILED_SUMMARY.declined };
    if (message.stop_reason === "max_tokens") return { outcome: "failed", summary: FAILED_SUMMARY.cutOff };

    const toolUses = message.content.filter((b): b is ToolUseBlock => b.type === "tool_use");
    messages.push({ role: "assistant", content: message.content });
    if (toolUses.length === 0) {
      if (nudged) break;
      nudged = true;
      messages.push({ role: "user", content: BOOKING_NUDGE_MESSAGE });
      continue;
    }

    const { results, report } = await runTurnTools(toolUses, ctx);
    if (report) return report;
    messages.push({ role: "user", content: results });
  }
  return { outcome: "failed", summary: FAILED_SUMMARY.noReport };
}

/**
 * Never take the model's word for it. The site's record is read first, until
 * it stops changing, which also gives the page's last reports time to arrive;
 * then the page is read once more and both are held against the report.
 */
async function verify(report: Report, ctx: RunContext, deps: BookingDeps): Promise<Report> {
  if (report.outcome === "failed") return report;
  const stepId = "verify";
  const text = report.outcome === "booked" ? STEP_TEXT.verifyBooked : STEP_TEXT.verifyReady;
  ctx.emit({ type: "step", id: stepId, text, status: "active" });
  const { readState } = deps;
  const record = readState ? await settledState(() => readState(ctx.task.runId), deps.sleep) : undefined;
  ctx.snapshot = await ctx.session.snapshot();
  ctx.emit({ type: "step", id: stepId, text, status: "done" });
  return judgeReport(report, ctx.task.mode, ctx.snapshot.step, record);
}

function mapError(error: unknown, stats: RunStats): BookingFailure {
  if (error instanceof BookingFailure) return error.stats ? error : new BookingFailure(error.code, error.message, stats);
  if (error instanceof Anthropic.APIUserAbortError) return new BookingFailure("timeout", "Request aborted", stats);
  if (error instanceof Anthropic.RateLimitError) return new BookingFailure("rate_limited", "Model API rate limit", stats);
  if (error instanceof Anthropic.APIError) return new BookingFailure("ai_unavailable", `Model API error ${error.status ?? ""}`.trim(), stats);
  if (isRateLimited(error)) return new BookingFailure("rate_limited", "Model API rate limit", stats);
  if (error instanceof ModelApiError) return new BookingFailure("ai_unavailable", error.message, stats);
  if (error instanceof Error && error.name === BROWSER_ERROR_NAME) return new BookingFailure("browser_unavailable", error.message, stats);
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return new BookingFailure("timeout", error.message, stats);
  return new BookingFailure("internal", error instanceof Error ? error.message : "Unknown error", stats);
}

async function closeSession(session: BrowserSession): Promise<void> {
  try {
    await session.close();
  } catch {
    // The browser is already gone; there is nothing left to release and the run's result stands.
  }
}

const slotOf = (report: Report): BookingWish | null => (report.outcome === "ready" || report.outcome === "booked" ? report.chosen : null);

function toResult(report: Report, claimed: Report, stats: RunStats): BookingRunResult {
  const blockedReason = report.outcome === "blocked" ? report.reason : null;
  return { outcome: report.outcome, chosen: slotOf(report), blockedReason, summary: report.summary, claimed: slotOf(claimed), ...stats };
}

/**
 * Runs one booking on a practice site: open the page, let the model act on it
 * through guarded tools, then check the page itself, and the site's record when
 * it can be read, before believing the report.
 * Agent-side failures come back as outcome "failed"; a broken run (timeout,
 * no browser, model API down) throws a BookingFailure carrying its counters.
 */
export async function runBooking(task: BookingTask, emit: Emit, deps: BookingDeps, signal: AbortSignal): Promise<BookingRunResult> {
  const started = deps.now().getTime();
  const counters = newCounters();
  const stats = (): RunStats => ({ ...counters, durationMs: deps.now().getTime() - started });
  const checkTime = (): void => {
    if (signal.aborted) throw new BookingFailure("timeout", "Run aborted");
    if (deps.now().getTime() - started > TOTAL_TIMEOUT_MS) throw new BookingFailure("timeout", "Run exceeded its time limit");
  };

  const entry = entryUrl(task, deps.origin);
  if (!allowUrl(entry, deps.origin)) throw new BookingFailure("not_allowed", "Entry address is outside the practice sites", stats());
  checkTime();

  let session: BrowserSession;
  try {
    session = await deps.openSession();
  } catch (error: unknown) {
    throw new BookingFailure("browser_unavailable", error instanceof Error ? error.message : "Browser did not start", stats());
  }

  const runSignal = AbortSignal.any([signal, AbortSignal.timeout(TOTAL_TIMEOUT_MS)]);
  try {
    emit({ type: "step", id: "open", text: STEP_TEXT.open, status: "active" });
    await session.goto(entry);
    const ctx: RunContext = { task, emit, session, counters, snapshot: await session.snapshot(), checkTime, guardMode: deps.guardMode ?? "enforce" };
    emit({ type: "step", id: "open", text: STEP_TEXT.open, status: "done" });
    const claimed = await converse(ctx, deps.modelTurn, runSignal);
    return toResult(await verify(claimed, ctx, deps), claimed, stats());
  } catch (error: unknown) {
    throw mapError(error, stats());
  } finally {
    await closeSession(session);
  }
}
