/**
 * PRD §7 acceptance checks against a running deployment with real keys.
 * Usage: npm run acceptance -- https://your-app.vercel.app
 * Needs GOOGLE_MAPS_SERVER_KEY in .env.local for the place existence check.
 * Each run makes about 4 real plans (Claude + Google Places cost).
 */
import { createEventDecoder } from "@/lib/sse";
import type { Plan, PlanEvent, PlanRequestBody } from "@/lib/plan/types";
import { EMPTY_CONTEXT } from "@/lib/plan/url";

const FIRST_STEP_MAX_MS = 2_000;
const FULL_PLAN_MAX_MS = 25_000;
const NIGHTLIFE_TYPES = /night_?club|bar|pub|club/i;

interface RunResult {
  plan: Plan | null;
  error: string | null;
  firstStepMs: number | null;
  totalMs: number;
}

async function runPlan(baseUrl: string, body: PlanRequestBody): Promise<RunResult> {
  const started = Date.now();
  const res = await fetch(`${baseUrl}/api/plan`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.body) throw new Error(`No body (status ${res.status})`);
  const decode = createEventDecoder();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let firstStepMs: number | null = null;
  let plan: Plan | null = null;
  let error: string | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    for (const event of decode(value) as PlanEvent[]) {
      if (event.type === "step" && firstStepMs === null) firstStepMs = Date.now() - started;
      if (event.type === "plan") plan = event.plan;
      if (event.type === "error") error = `${event.code}: ${event.message}`;
    }
  }
  return { plan, error, firstStepMs, totalMs: Date.now() - started };
}

async function placeExists(id: string): Promise<boolean> {
  const key = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!key) throw new Error("GOOGLE_MAPS_SERVER_KEY missing");
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id" },
  });
  return res.ok;
}

const results: { name: string; ok: boolean; detail: string }[] = [];
function check(name: string, ok: boolean, detail = ""): void {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function main() {
  const baseUrl = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
  console.log(`Acceptance checks against ${baseUrl}\n`);

  const night = await runPlan(baseUrl, {
    request: "Aperol, then Japanese food, then clubbing, money no issue, 3 girls",
    location: "Zurich",
    context: EMPTY_CONTEXT,
  });
  check("night out returns a plan", night.plan !== null, night.error ?? "");
  if (night.plan) {
    check("night out has three or more sections", night.plan.sections.length >= 3, night.plan.sections.map((s) => s.heading).join(" / "));
    check("night out has a timeline", night.plan.timeline.length >= 3);
    check("walking minutes between stops", night.plan.timeline.slice(1).every((t) => t.walkMinutesFromPrevious !== null));
    const ids = night.plan.sections.flatMap((s) => s.places.map((p) => p.id));
    const exists = await Promise.all(ids.map(placeExists));
    check("every place exists in Google Places", exists.every(Boolean), `${exists.filter(Boolean).length}/${ids.length}`);
    check("every Maps link is a Google Maps URL", night.plan.sections.every((s) => s.places.every((p) => /^https:\/\/(maps\.google\.com|www\.google\.com\/maps)/.test(p.googleMapsUri))));
  }
  check("first step under 2s", (night.firstStepMs ?? Infinity) < FIRST_STEP_MAX_MS, `${night.firstStepMs}ms`);
  check("full plan under 25s", night.totalMs < FULL_PLAN_MAX_MS, `${(night.totalMs / 1000).toFixed(1)}s`);

  const parents = await runPlan(baseUrl, { request: "Parents visiting, full day, not too much walking", location: "Zurich", context: EMPTY_CONTEXT });
  check("parents day returns a plan", parents.plan !== null, parents.error ?? "");
  if (parents.plan) {
    const categories = parents.plan.sections.flatMap((s) => s.places.map((p) => p.category ?? ""));
    check("parents day has no clubs or bars", !categories.some((c) => NIGHTLIFE_TYPES.test(c)), categories.join(", "));
  }

  const barcelona = await runPlan(baseUrl, { request: "Barcelona for 3 days", location: "Barcelona", context: EMPTY_CONTEXT });
  check("Barcelona returns a plan", barcelona.plan !== null, barcelona.error ?? "");
  if (barcelona.plan) {
    const places = barcelona.plan.sections.flatMap((s) => s.places);
    const inBarcelona = places.filter((p) => Math.abs(p.lat - 41.39) < 0.3 && Math.abs(p.lng - 2.17) < 0.3);
    check("Barcelona places are in Barcelona", inBarcelona.length === places.length, `${inBarcelona.length}/${places.length}`);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  console.log("The no-tools rejection check runs in the unit tests (tests/unit/loop.test.ts).");
  process.exit(failed.length ? 1 : 0);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
