import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";
import type { AgentRecord } from "@/lib/plan/types";

const SEARCH_STEP_PREFIX = "search-";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "5 steps, 2 searches, 31 places checked" */
function summaryOf({ steps, placesChecked }: AgentRecord): string {
  const searches = steps.filter((step) => step.id.startsWith(SEARCH_STEP_PREFIX)).length;
  return [plural(steps.length, "step", "steps"), ...(searches > 0 ? [plural(searches, "search", "searches")] : []), ...(placesChecked > 0 ? [`${plural(placesChecked, "place", "places")} checked`] : [])].join(", ");
}

/**
 * The work log on a finished plan: the real steps of the run that made this
 * version, folded away. They are kept with the plan, so the block is the same
 * after a reload.
 */
export function AgentLog({ agent }: { agent: AgentRecord | undefined }) {
  return (
    <section className="mt-12 border-t border-line pt-4">
      {agent && agent.steps.length > 0 && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-control text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
            <span>
              What the agent did
              <span className="ml-2 font-normal tabular-nums text-muted">{summaryOf(agent)}</span>
            </span>
            <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" className="flex-none text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ol className="mb-4 mt-2 space-y-2.5 text-sm text-ink">
            {agent.steps.map((step) => (
              <li key={step.id} className="flex items-start gap-3">
                <span className="mt-px grid size-[18px] flex-none place-items-center rounded-full bg-amber text-white">
                  <Check size={12} strokeWidth={1.75} aria-hidden="true" />
                </span>
                {step.text}
              </li>
            ))}
          </ol>
        </details>
      )}
      <p className="mt-1 text-xs text-muted">
        Every place in this plan was checked against what Google returned.{" "}
        <Link href="/results" className="text-red underline underline-offset-2">
          See the agent evaluation
        </Link>
      </p>
      <p className="mt-1 text-xs text-muted">Places, ratings, photos, opening hours and routes from Google Maps.</p>
    </section>
  );
}
