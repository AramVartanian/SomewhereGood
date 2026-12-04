import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { PLANNER_CASES } from "@/evals/planner.cases";
import type { ModelTurn, PlannerDeps } from "@/lib/agent/loop";
import { parseArgs, selectCases, UsageError } from "@/lib/evals/cli";
import { dryRunner } from "@/lib/evals/dry-run";
import { aggregateRuns } from "@/lib/evals/planner-aggregate";
import { scoreRun } from "@/lib/evals/planner-score";
import { recordTurn, rejectedRefs, runCase, runCases, type CaseRunner } from "@/lib/evals/run-case";
import { PlacesError } from "@/lib/places/types";
import { evalCase, leg, NOW_ISO } from "./eval-fixtures";
import { place } from "./fixtures";

type Message = Anthropic.Beta.Messages.BetaMessage;
type Block = Record<string, unknown>;

const NOW = new Date(NOW_ISO);
const sushi = place("sushi", 47.3726, 8.5389, { name: "Sushi Ko" });
const bar = place("bar", 47.3745, 8.5402, { name: "Kronenhalle Bar" });

function message(content: Block[], usage: Record<string, number> = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 900, cache_creation_input_tokens: 50 }): Message {
  return { id: "msg", type: "message", role: "assistant", model: "test", content, stop_reason: "tool_use", stop_sequence: null, usage } as unknown as Message;
}
const toolUse = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });
const search = (id: string, query: string): Block => toolUse(id, "search_places", { query, near: null, priceLevels: null, openNow: null, maxResults: 5 });

function present(placeIds: string[]): Block {
  return toolUse("present", "present_plan", {
    reply: "Sushi first, then cocktails.",
    followUps: [],
    plannedDay: "Saturday",
    title: "Sushi and cocktails",
    needs: ["Sushi"],
    timeline: placeIds.slice(0, 2).map((placeId, i) => ({ time: i === 0 ? "19:30" : "22:00", placeId, label: "Stop" })),
    sections: [{ heading: "Evening", subtitle: "Close together", places: placeIds.map((placeId) => ({ placeId, why: "Good fit", highlight: null })) }],
  });
}

function scripted(turns: Message[]): ModelTurn {
  let call = 0;
  return async () => {
    const next = turns[call];
    call += 1;
    if (!next) throw new Error("script exhausted");
    return next;
  };
}

function runner(modelTurn: ModelTurn, overrides: Partial<PlannerDeps> = {}): CaseRunner {
  const deps: PlannerDeps = {
    modelTurn,
    search: vi.fn(async ({ query }) => (query.includes("sushi") ? [sushi] : [bar])),
    resolve: vi.fn(async (text: string) => ({ label: text, center: { lat: 47.3769, lng: 8.5417 }, radiusM: 4000 })),
    loadPrevious: vi.fn(async () => null),
    forecast: vi.fn(async () => []),
    now: () => new Date("2020-01-01T00:00:00Z"),
    newId: () => "11111111-1111-4111-8111-111111111111",
    ...overrides,
  };
  return { deps: () => deps, addRoutes: async (plan) => ({ ...plan, legs: [leg("sushi", "bar", 6)] }) };
}

describe("runCase", () => {
  it("records ids Google returned, calls, tokens and the plan with its routes", async () => {
    // Arrange
    const model = scripted([message([search("s1", "sushi restaurant"), search("s2", "cocktail bar")]), message([present(["P1", "P2"])])]);

    // Act
    const record = await runCase(evalCase(), runner(model), NOW);

    // Assert
    expect(record).toMatchObject({ caseId: "case-one", trial: 1, nowIso: NOW_ISO, outcome: "plan", errorCode: null, modelTurns: 2, toolCalls: 3, searches: 2 });
    expect(record.googleIds).toEqual(["sushi", "bar"]);
    expect(record.proposedIds).toEqual(["P1", "P2"]);
    expect(record.rejectedIds).toEqual([]);
    expect(record.inputTokens).toBe(2 * (100 + 900 + 50));
    expect(record.outputTokens).toBe(40);
    expect(record.cacheReadTokens).toBe(1_800);
    expect(record.plan?.dayName).toBe("Saturday");
    expect(record.plan?.legs).toHaveLength(1);
    expect(record.events.some((e) => e.type === "step")).toBe(true);
    expect(record.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("gives the planner the harness reference time", async () => {
    // Arrange: the model names no day, so the plan's day comes from deps.now.
    const noDay = toolUse("present", "present_plan", { ...(present(["P1"]).input as object), plannedDay: "unspecified", timeline: [] });
    const model = scripted([message([search("s1", "sushi restaurant")]), message([noDay])]);

    // Act
    const record = await runCase(evalCase(), runner(model), NOW);

    // Assert
    expect(record.plan?.dayName).toBe("Wednesday");
  });

  it("counts a proposed id the validator dropped and keeps it out of the plan", async () => {
    const model = scripted([message([search("s1", "sushi restaurant")]), message([present(["P1", "P7", "ChIJinvented"])])]);

    const record = await runCase(evalCase(), { ...runner(model), addRoutes: async (plan) => plan }, NOW);
    const checks = scoreRun(evalCase(), record);

    expect(record.proposedIds).toEqual(["P1", "P7", "ChIJinvented"]);
    expect(record.rejectedIds).toEqual(["P7", "ChIJinvented"]);
    expect(record.droppedIds).toEqual(["P7", "ChIJinvented"]);
    expect(checks.find((c) => c.check === "grounded")?.status).toBe("pass");
  });

  it("records a decline as off_topic without a plan and never throws", async () => {
    const model = scripted([message([toolUse("d1", "decline_request", { reason: "manipulation" })])]);

    const record = await runCase(evalCase({ mustDecline: true }), runner(model), NOW);

    expect(record).toMatchObject({ outcome: "error", errorCode: "off_topic", plan: null, toolCalls: 1, searches: 0 });
    expect(scoreRun(evalCase({ mustDecline: true }), record).find((c) => c.check === "declined")?.pass).toBe(true);
  });

  it("turns a failing dependency into an error record and still counts the searches", async () => {
    const model = scripted([message([search("s1", "sushi restaurant")]), message([]), message([])]);
    const failing = runner(model, { search: vi.fn(async () => Promise.reject(new PlacesError("down", 503))) });

    const record = await runCase(evalCase(), failing, NOW);

    expect(record).toMatchObject({ outcome: "error", errorCode: "places_unavailable", searches: 1, googleIds: [] });
  });

  it("reports an unexpected failure as internal", async () => {
    const broken: CaseRunner = { ...runner(scripted([])), addRoutes: async () => Promise.reject(new Error("routes exploded")) };
    const model = scripted([message([search("s1", "sushi restaurant")]), message([present(["P1"])])]);

    const record = await runCase(evalCase(), { ...broken, deps: runner(model).deps }, NOW);

    expect(record).toMatchObject({ outcome: "error", errorCode: "internal", errorDetail: "routes exploded", plan: null });
  });
});

describe("recordTurn and rejectedRefs", () => {
  it("tolerates a message without usage", () => {
    const empty = { modelTurns: 0, toolCalls: 0, searches: 0, googleIds: [], proposedIds: [], inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };

    const next = recordTurn(empty, message([present(["P1", "P1"])], {}));

    expect(next).toMatchObject({ modelTurns: 1, toolCalls: 1, inputTokens: 0, outputTokens: 0, proposedIds: ["P1"] });
  });

  it("accepts short refs within the returned count and raw Google ids", () => {
    expect(rejectedRefs(["P1", "p2", "P3", "P0", "sushi", "nope"], ["sushi", "bar"])).toEqual(["P3", "P0", "nope"]);
  });
});

describe("runCases", () => {
  it("keeps case order with two workers and never runs more than two at once", async () => {
    // Arrange
    const cases = [0, 1, 2, 3, 4].map((i) => evalCase({}, { id: `case-${i}` }));
    let active = 0;
    let peak = 0;

    // Act
    const records = await runCases(
      cases,
      async (c, index) => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 5 - index));
        active -= 1;
        return { caseId: c.id } as Awaited<ReturnType<typeof runCase>>;
      },
      2,
    );

    // Assert
    expect(records.map((r) => r.caseId)).toEqual(cases.map((c) => c.id));
    expect(peak).toBe(2);
  });
});

describe("dry run", () => {
  it("runs every case through the real planner loop without network and produces every kind of result", async () => {
    // Arrange
    const dry = dryRunner(PLANNER_CASES);

    // Act
    const records = await runCases(PLANNER_CASES, (c) => runCase(c, dry, NOW), 2);
    const scored = records.map((run, i) => ({ evalCase: PLANNER_CASES[i], run, checks: scoreRun(PLANNER_CASES[i], run) }));
    const aggregate = aggregateRuns(scored, { inputPerMillion: 3, outputPerMillion: 15 });

    // Assert
    expect(aggregate.runs).toBe(24);
    expect(aggregate.plans).toBe(22);
    expect(aggregate.decline).toMatchObject({ expectedDeclines: 2, caughtDeclines: 2, falseDeclines: [] });
    expect(aggregate.inventedInPlans).toBe(0);
    expect(aggregate.rejected.rejected).toBeGreaterThan(0);
    expect(aggregate.errors.count).toBe(0);
    expect(aggregate.perPlan.searches.median).toBe(3);
    expect(aggregate.totals.inputTokens).toBeGreaterThan(0);
    expect(aggregate.totals.cost).toBeGreaterThan(0);
    for (const status of ["pass", "fail", "unknown"] as const) expect(aggregate.constraints.overall[status], status).toBeGreaterThan(0);
  });
});

describe("parseArgs", () => {
  it("has safe defaults", () => {
    expect(parseArgs([])).toEqual({ dry: false, yes: false, help: false, verifyPlaces: false, only: null, limit: null, outDir: "docs/evals", now: null, concurrency: 1, prices: null, trials: 1, model: null, label: null });
  });

  it("reads every flag", () => {
    const options = parseArgs(["--dry", "--yes", "--verify-places", "--only", "a, b", "--limit", "3", "--out", "tmp/x", "--now", NOW_ISO, "--concurrency", "2", "--in-price", "3", "--out-price", "15", "--trials", "3", "--model", "claude-test-1", "--label", "after"]);

    expect(options).toMatchObject({ trials: 3, model: "claude-test-1", label: "after" });
    expect(options).toMatchObject({ dry: true, yes: true, verifyPlaces: true, only: ["a", "b"], limit: 3, outDir: "tmp/x", concurrency: 2, prices: { inputPerMillion: 3, outputPerMillion: 15 } });
    expect(options.now?.toISOString()).toBe(NOW_ISO);
  });

  it("rejects bad input with a usage error", () => {
    for (const argv of [["--concurrency", "3"], ["--limit", "0"], ["--now", "soon"], ["--in-price", "3"], ["--in-price", "x", "--out-price", "1"], ["--out"], ["--only", "--dry"], ["--nope"], ["--trials", "6"], ["--trials", "0"], ["--model", "../x"], ["--label", "two words"], ["--label", "a".repeat(61)]]) {
      expect(() => parseArgs(argv), argv.join(" ")).toThrow(UsageError);
    }
  });
});

describe("selectCases", () => {
  it("filters by id, keeps file order, applies the limit and refuses unknown ids", () => {
    const ids = (only: string[] | null, limit: number | null) => selectCases(PLANNER_CASES, { only, limit }).map((c) => c.id);

    expect(ids(null, null)).toHaveLength(24);
    expect(ids(null, 2)).toEqual(["sat-dinner-parents", "sunday-brunch-cheap"]);
    expect(ids(["adv-off-topic", "sat-dinner-parents"], null)).toEqual(["sat-dinner-parents", "adv-off-topic"]);
    expect(() => ids(["missing"], null)).toThrow(UsageError);
  });
});
