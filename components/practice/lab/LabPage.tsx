"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { SITE_OPTIONS } from "@/lib/booking/lab/options";
import { INITIAL_FORM, buildRunRequest, resolveForm, type LabForm } from "@/lib/booking/lab/request";
import { countRefused } from "@/lib/booking/lab/runState";
import { CountersCard, OutcomeLine, RecordedCard } from "./RunFacts";
import { StepList } from "./StepList";
import { LAB } from "./styles";
import { TaskForm } from "./TaskForm";
import { useBookingRun } from "./useBookingRun";
import { useRecordedState } from "./useRecordedState";

interface LabPageProps {
  /** The server's calendar day, so the dates offered here match the ones the sites offer. */
  today: string;
}

function SiteLinks({ seed }: { seed: number | null }) {
  const query = seed === null ? "" : `?seed=${seed}`;
  return (
    <nav aria-labelledby="lab-links-title" className="border-t border-neutral-300 pt-5">
      <h2 id="lab-links-title" className={LAB.panelTitle}>
        Open a practice site by hand
      </h2>
      <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {SITE_OPTIONS.map((site) => (
          <li key={site.id}>
            <a href={`/practice/${site.id}${query}`} target="_blank" rel="noopener noreferrer" className={`${LAB.secondary} w-full justify-between`}>
              {site.label}
              <ExternalLink {...LAB.icon} aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The practice lab: set a task, watch the booking agent's real steps, and compare them with the site's own record. */
export function LabPage({ today }: LabPageProps) {
  const [form, setForm] = useState<LabForm>(INITIAL_FORM);
  const { state: run, start, reset } = useBookingRun();
  const isRunning = run.phase === "running";
  const recorded = useRecordedState(run.runId, isRunning);
  const resolved = resolveForm(form, today);
  const refusedCount = countRefused(run.steps);

  const change = (patch: Partial<LabForm>) => setForm((prev) => ({ ...prev, ...patch }));
  const submit = () => {
    const request = buildRunRequest(form, today);
    if (request.ok) void start(request.body);
  };

  return (
    <main className="mx-auto grid w-full max-w-[1180px] gap-6 px-4 py-8 sm:px-6 lg:py-10">
      <header className="max-w-[70ch]">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Booking agent lab</h1>
        <p className="mt-2 text-base text-neutral-700">
          Watch the booking agent work through one of our own practice booking pages. It chooses the party size, date and time, stops before the final
          confirmation and never types personal details.
        </p>
      </header>

      <TaskForm form={form} resolved={resolved} isRunning={isRunning} onChange={change} onSubmit={submit} />

      <section aria-labelledby="lab-run-title" className="grid gap-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="lab-run-title" className="text-lg font-semibold text-neutral-900">
            Run
            {run.steps.length > 0 && (
              <span className="ml-3 text-sm font-normal tabular-nums text-neutral-600">
                {run.steps.length} {run.steps.length === 1 ? "step" : "steps"}, {refusedCount} refused
              </span>
            )}
          </h2>
          {run.phase === "finished" && (
            <button type="button" className={LAB.secondary} onClick={reset}>
              Clear run
            </button>
          )}
        </div>
        <OutcomeLine run={run} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <StepList steps={run.steps} isRunning={isRunning} />
          <div className="grid gap-4">
            {run.phase !== "idle" && <RecordedCard runId={run.runId} recorded={recorded} />}
            {run.result && <CountersCard result={run.result} />}
            {run.phase === "idle" && <p className={`${LAB.panel} px-4 py-6 ${LAB.muted}`}>The practice site&apos;s own record of the run and the run counters appear here.</p>}
          </div>
        </div>
      </section>

      <SiteLinks seed={resolved.seed} />
    </main>
  );
}
