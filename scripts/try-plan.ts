/**
 * Runs one plan against the real APIs and prints the event stream.
 * Usage: npm run try-plan -- "Aperol, then Japanese food, then clubbing, 3 girls" Zurich
 * Reads keys from .env.local.
 */
import { randomUUID } from "node:crypto";
import { plannerTurn } from "@/lib/agent/model";
import { runPlan } from "@/lib/agent/loop";
import { resolveLocation, searchPlaces } from "@/lib/places/client";
import { planRequestSchema } from "@/lib/plan/request";
import { addLegs } from "@/lib/plan/legs";
import { computeLeg, departureFor } from "@/lib/routes/client";
import { describeLeg } from "@/lib/routes/describe";
import { fetchForecast } from "@/lib/weather/client";

async function main() {
  const [request, location = "Zurich"] = process.argv.slice(2);
  if (!request) {
    console.error('Usage: npm run try-plan -- "<request>" [location]');
    process.exit(1);
  }
  const started = Date.now();
  const elapsed = () => `${((Date.now() - started) / 1000).toFixed(1)}s`;

  const planned = await runPlan(
    planRequestSchema.parse({ request, location }),
    (event) => {
      if (event.type === "step") console.log(`[${elapsed()}] ${event.status === "done" ? "done  " : "start "} ${event.text}`);
      if (event.type === "needs") console.log(`[${elapsed()}] needs  ${event.needs.join(" · ")}`);
    },
    { modelTurn: plannerTurn(), search: searchPlaces, resolve: async (text, options) => {
        const found = await resolveLocation(text, options);
        console.log(`[${elapsed()}] found  ${text} -> ${found.label} (${found.timeZone ?? "no time zone"}, ${found.inChf ? "CHF" : "local prices"})`);
        return found;
      }, loadPrevious: async () => null, forecast: fetchForecast, now: () => new Date(), newId: randomUUID },
    AbortSignal.timeout(60_000),
  );
  const now = new Date();
  const result = { ...planned, plan: await addLegs(planned.plan, computeLeg, (day, time) => departureFor(day, time, now, planned.plan.timeZone)) };
  console.log(`  city: ${result.plan.location}, clock ${result.plan.timeZone ?? "default"}`);
  for (const leg of result.plan.legs) console.log(`  route: ${describeLeg(leg)}${leg.estimated ? " [estimate]" : ""}`);

  console.log(`\n${result.plan.title}  (${elapsed()}, ${result.toolCalls} tool calls, ${result.droppedIds.length} dropped, ${result.plan.dayName})`);
  console.log(`  reply: ${result.plan.reply}`);
  for (const f of result.plan.followUps) console.log(`  ? ${f.question}  [${f.options.join(" | ")}]`);
  for (const stop of result.plan.timeline) {
    console.log(`  ${stop.time}  ${stop.placeName}${stop.minutesFromPrevious ? `  (${stop.minutesFromPrevious} min walk)` : ""}`);
  }
  for (const section of result.plan.sections) {
    console.log(`\n## ${section.heading}: ${section.subtitle}`);
    for (const p of section.places) {
      const open = p.openAtPlannedTime === null ? "" : p.openAtPlannedTime ? ` open at ${p.plannedTime}` : ` CLOSED at ${p.plannedTime}`;
      console.log(`  ${p.pinLabel}. ${p.name}  ${p.rating ?? "-"}★ ${p.price ?? ""}  [${p.hoursOnPlannedDay ?? "?"}]${open}\n     ${p.why}`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
