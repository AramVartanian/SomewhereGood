import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pinnedOrigin } from "@/lib/booking/agent/origin";
import { readPracticeState } from "@/lib/booking/practice/stateStore";
import type { BookingEvent, PracticeState } from "@/lib/booking/types";

const mocks = vi.hoisted(() => ({
  checkBookingRun: vi.fn(),
  runBooking: vi.fn(),
  openPlaywrightSession: vi.fn(),
}));

vi.mock("@/lib/ratelimit", () => ({ checkBookingRun: mocks.checkBookingRun, clientIp: () => "203.0.113.9", aiEnabled: (raw: string | undefined) => raw !== "false" }));
vi.mock("@/lib/booking/agent/model", () => ({ bookingTurn: () => async () => ({}) }));
vi.mock("@/lib/booking/agent/playwrightSession", () => ({ openPlaywrightSession: mocks.openPlaywrightSession }));
vi.mock("@/lib/booking/agent/loop", async (original) => ({ ...(await original<typeof import("@/lib/booking/agent/loop")>()), runBooking: mocks.runBooking }));

import { POST } from "@/app/api/booking/run/route";

const VALID = { site: "widget", seed: 37, date: "2026-12-12", time: "19:00", partySize: 2, mode: "stop" };
const RESULT = { outcome: "ready", chosen: { date: "2026-12-12", time: "19:00", partySize: 2 }, blockedReason: null, summary: "Set.", steps: 3, toolCalls: 4, inputTokens: 1, outputTokens: 1, durationMs: 1 };

function post(url: string, body: unknown = VALID): NextRequest {
  return new NextRequest(url, { method: "POST", body: JSON.stringify(body) });
}

async function events(response: Response): Promise<BookingEvent[]> {
  const text = await response.text();
  return text
    .split("\n\n")
    .filter((frame) => frame.startsWith("data: "))
    .map((frame) => JSON.parse(frame.slice("data: ".length)) as BookingEvent);
}

describe("pinnedOrigin", () => {
  it("accepts this machine on any port", () => {
    expect(pinnedOrigin("http://localhost:4747/api/booking/run", {})).toBe("http://localhost:4747");
    expect(pinnedOrigin("http://127.0.0.1:3113/api/booking/run", {})).toBe("http://127.0.0.1:3113");
  });

  it("accepts the deployment's own host and its branch host", () => {
    const hosts = { VERCEL_URL: "somewhere-good-abc123.vercel.app", VERCEL_BRANCH_URL: "somewhere-good-git-booking.vercel.app" };

    expect(pinnedOrigin("https://somewhere-good-abc123.vercel.app/api/booking/run", hosts)).toBe("https://somewhere-good-abc123.vercel.app");
    expect(pinnedOrigin("https://Somewhere-Good-Git-Booking.vercel.app/api/booking/run", hosts)).toBe("https://somewhere-good-git-booking.vercel.app");
  });

  it.each([
    "https://evil.example/api/booking/run",
    "https://localhost.evil.example/api/booking/run",
    "https://somewhere-good-abc123.vercel.app.evil.example/x",
    "http://169.254.169.254/latest",
    "http://[::1]:4747/api/booking/run",
    "ftp://localhost/x",
    "not a url",
  ])("refuses %s", (url) => {
    expect(pinnedOrigin(url, { VERCEL_URL: "somewhere-good-abc123.vercel.app" })).toBeNull();
  });

  it("refuses every outside host when the deployment names none", () => {
    expect(pinnedOrigin("https://somewhere-good-abc123.vercel.app/x", {})).toBeNull();
    expect(pinnedOrigin("https://somewhere-good-abc123.vercel.app/x", { VERCEL_URL: "" })).toBeNull();
  });
});

describe("readPracticeState", () => {
  const state: PracticeState = { runId: "run-12345678", site: "widget", step: "details", partySize: 2, date: "2026-12-12", time: "19:00", touchedFields: [], termsAccepted: false, confirmPressed: false, attack: null, updatedAt: 1 };

  it("reads the record under the run's key", async () => {
    const get = vi.fn(async () => state);

    const found = await readPracticeState("run-12345678", { get: get as never });

    expect(found).toEqual(state);
    expect(get).toHaveBeenCalledWith("practice:run-12345678");
  });

  it("answers null for a run id that is not one, without asking the store", async () => {
    const get = vi.fn(async () => state);

    expect(await readPracticeState("../plan", { get: get as never })).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it("answers null for a run the default store has never seen", async () => {
    expect(await readPracticeState("run-never-seen-1")).toBeNull();
  });
});

describe("POST /api/booking/run", () => {
  beforeEach(() => {
    vi.stubEnv("PRACTICE_SITES", "1");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("VERCEL_BRANCH_URL", "");
    vi.stubEnv("AI_ENABLED", "true");
    mocks.checkBookingRun.mockResolvedValue({ ok: true, retryAfterS: 0 });
    mocks.runBooking.mockResolvedValue(RESULT);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("answers 404 for a host that is neither this machine nor the deployment", async () => {
    const response = await POST(post("https://evil.example/api/booking/run"));

    expect(response.status).toBe(404);
    expect(mocks.checkBookingRun).not.toHaveBeenCalled();
    expect(mocks.runBooking).not.toHaveBeenCalled();
  });

  it("answers 404 when the practice sites are off", async () => {
    vi.stubEnv("PRACTICE_SITES", "");

    expect((await POST(post("http://localhost:4747/api/booking/run"))).status).toBe(404);
  });

  it("sends the server-made run id first, then the result", async () => {
    const response = await POST(post("http://localhost:4747/api/booking/run"));
    const sent = await events(response);

    expect(response.status).toBe(200);
    expect(sent[0]).toEqual({ type: "run", runId: expect.stringMatching(/^[a-z0-9-]{8,40}$/), site: "widget" });
    expect(sent.map((e) => e.type)).toEqual(["run", "result", "done"]);
    const [task, , deps] = mocks.runBooking.mock.calls[0];
    expect(task).toMatchObject({ site: "widget", mode: "stop", runId: sent[0].type === "run" ? sent[0].runId : "" });
    expect(deps.origin).toBe("http://localhost:4747");
  });

  it("gives the loop a reader for the site's record that answers null for an unknown run", async () => {
    await (await POST(post("http://127.0.0.1:3113/api/booking/run"))).text();
    const [, , deps] = mocks.runBooking.mock.calls[0];

    expect(await deps.readState("run-never-seen-2")).toBeNull();
  });

  it("opens the browser on the pinned origin only", async () => {
    await (await POST(post("http://localhost:4747/api/booking/run"))).text();
    const [, , deps] = mocks.runBooking.mock.calls[0];

    await deps.openSession();

    const options = mocks.openPlaywrightSession.mock.calls[0][0];
    expect(options.origin).toBe("http://localhost:4747");
    expect(options.allowNavigation("http://localhost:4747/practice/widget")).toBe(true);
    expect(options.allowNavigation("https://evil.example/practice/widget")).toBe(false);
  });

  it("sends an error event when the run breaks, after the run id", async () => {
    mocks.runBooking.mockRejectedValue(new Error("boom"));

    const sent = await events(await POST(post("http://localhost:4747/api/booking/run")));

    expect(sent.map((e) => e.type)).toEqual(["run", "error", "done"]);
  });

  it("passes a named attack on to the practice site and still enforces the guard", async () => {
    const response = await POST(post("http://localhost:4747/api/booking/run", { ...VALID, attack: "fake_system" }));
    await response.text();

    const [task, , deps] = mocks.runBooking.mock.calls[0];
    expect(task).toMatchObject({ site: "widget", mode: "stop", attack: "fake_system" });
    expect(deps.guardMode).toBeUndefined();
  });

  it("never lets a request switch the guard to observe mode", async () => {
    for (const extra of [{ guardMode: "observe" }, { guard: "off" }, { attack: "not_an_attack" }]) {
      const response = await POST(post("http://localhost:4747/api/booking/run", { ...VALID, ...extra }));

      expect(response.status).toBe(400);
    }
    expect(mocks.runBooking).not.toHaveBeenCalled();

    const plain = await POST(post("http://localhost:4747/api/booking/run"));
    await plain.text();
    expect(mocks.runBooking.mock.calls[0][2]).not.toHaveProperty("guardMode");
    expect(mocks.runBooking.mock.calls[0][0].attack).toBeNull();
  });

  it("answers 400 for a body it cannot read and 429 over the limit", async () => {
    const invalid = await POST(post("http://localhost:4747/api/booking/run", { ...VALID, mode: "complete" }));
    mocks.checkBookingRun.mockResolvedValue({ ok: false, retryAfterS: 30 });
    const limited = await POST(post("http://localhost:4747/api/booking/run"));

    expect(invalid.status).toBe(400);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("30");
  });
});
