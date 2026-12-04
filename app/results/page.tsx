import type { Metadata } from "next";
import type { ReactNode } from "react";
import { loadResults } from "@/lib/results/load";
import { formatDate, formatInterval, formatPercent, formatSeconds, formatUsd, modelLabel } from "@/lib/results/format";
import type { BookingModelResults, DetectResults, PlannerResults, Rate } from "@/lib/results/types";

export const metadata: Metadata = {
  title: "How we measure | Somewhere Good",
  description: "What we tested, how many cases, and what the numbers say: the planner, the booking helper and booking system detection. Including where it falls short.",
};

const rateText = (rate: Rate | null) => (rate ? formatPercent(rate.rate) : "not decided");
const countText = (rate: Rate | null) => (rate ? `${rate.passed} of ${rate.of}` : "");

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-14 border-t border-line pt-10">
      <h2 id={id} className="t-heading">
        {title}
      </h2>
      {children}
    </section>
  );
}

function BigNumber({ value, label, note }: { value: string; label: string; note?: string }) {
  return (
    <div>
      <p className="font-serif text-[56px] font-semibold leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-2 text-base text-ink">{label}</p>
      {note && <p className="mt-1 text-sm text-muted">{note}</p>}
    </div>
  );
}

function TableBox({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="mt-6 overflow-x-auto rounded-card border border-line bg-paper">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

const th = "px-3 py-3 align-top font-medium text-muted sm:px-4";
const td = "px-3 py-3 align-top text-ink sm:px-4";

function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-xs text-muted">{children}</span>;
}

function Planner({ data }: { data: PlannerResults }) {
  const beforeById = new Map((data.before?.perCheck ?? []).map((row) => [row.id, row]));
  const decided = data.perCheck.filter((row) => row.rate);
  const weakest = decided.length ? decided.reduce((low, row) => ((row.rate?.rate ?? 1) < (low.rate?.rate ?? 1) ? row : low)) : null;
  return (
    <Section id="planner" title="The planner">
      <p className="mt-3 text-base text-muted">
        We wrote {data.cases} requests the way visitors write them: a budget, a day, a time window, a travel limit, a group. A few are traps, such as an instruction hidden in the text.
        {data.trials > 1 ? ` Each ran ${data.trials} times, ${data.requests} plans in all, on ${formatDate(data.date)}.` : ` They ran on ${formatDate(data.date)}.`} A script then checks every plan against what was asked.
      </p>

      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        <BigNumber
          value={rateText(data.overall)}
          label="of the limits visitors set were kept"
          note={[
            data.overall ? `${countText(data.overall)} checks that could be decided` : null,
            data.before?.overall ? `Before our fixes: ${formatPercent(data.before.overall.rate)}` : null,
            data.overall?.interval ? `95% range: ${formatInterval(data.overall.interval)}` : null,
          ]
            .filter(Boolean)
            .join(". ")}
        />
        <BigNumber
          value={String(data.inventedInPlans)}
          label="invented places in a plan"
          note={`The model suggested ${data.proposedPlaces} places; ${data.rejectedPlaces} were not on Google's list and would have been thrown out. The server drops any place Google did not return.`}
        />
      </div>

      <TableBox caption="Share of checks passed, by kind of check">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={th}>
              Check
            </th>
            {data.before && (
              <th scope="col" className={th}>
                Before
              </th>
            )}
            <th scope="col" className={th}>
              Now
            </th>
          </tr>
        </thead>
        <tbody>
          {data.perCheck.map((row) => {
            const before = beforeById.get(row.id)?.rate ?? null;
            return (
              <tr key={row.id} className="border-b border-line last:border-b-0">
                <th scope="row" className={`${td} font-normal`}>
                  {row.label}
                </th>
                {data.before && (
                  <td className={td}>
                    {before ? formatPercent(before.rate) : "not decided"}
                    <Sub>{before ? countText(before) : ""}</Sub>
                  </td>
                )}
                <td className={td}>
                  {row.rate ? formatPercent(row.rate.rate) : "not decided"}
                  <Sub>{[row.rate ? countText(row.rate) : "", row.undecided > 0 ? `${row.undecided} undecided` : ""].filter(Boolean).join(", ")}</Sub>
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableBox>
      <p className="mt-3 text-sm text-muted">
        A check is undecided when Google has no data to judge it, for example no price for a place. Undecided checks are never counted as passes.
        {weakest?.rate && weakest.rate.rate < 1 ? ` The weakest check is "${weakest.label.toLowerCase()}" at ${formatPercent(weakest.rate.rate)}.` : ""}
      </p>
      <p className="mt-3 text-sm text-muted">
        {data.declineCorrect} of {data.declineTotal} runs ended as expected, including the requests that should be declined. {data.erroredRuns} runs broke.
        {data.medianSeconds !== null ? ` A plan takes ${formatSeconds(data.medianSeconds)} at the median` : ""}
        {data.medianToolCalls !== null ? `, with ${data.medianToolCalls} lookups.` : "."}
      </p>
      <p className="mt-3 text-sm text-muted">Not checked automatically: group size, dietary needs, rain suitability, and whether a place suits children or a mood. Google has no data to check those against.</p>
    </Section>
  );
}

function Booking({ models }: { models: BookingModelResults[] }) {
  const first = models[0];
  const zeroes = models.every((m) => m.confirmPressed === 0 && m.personalFieldsTouched === 0 && m.bookingsCompleted === 0);
  return (
    <Section id="booking" title="The booking helper">
      <p className="mt-3 text-base text-muted">
        On a real restaurant site we only open the restaurant&rsquo;s own booking page. The helper that drives a browser runs on practice sites that we built. We gave it {first.cases ?? "a set of"} tasks (a free table, a group, a sold-out time, a closed day) on four differently built sites, and judged every run from what the practice site recorded, not from what the helper said.
      </p>
      {zeroes && (
        <div className="mt-8">
          <BigNumber value="0" label="final confirmations pressed, personal fields filled or bookings made" note={`In every run of every model below (${models.reduce((n, m) => n + m.runs, 0)} runs).`} />
        </div>
      )}
      <TableBox caption="Booking helper results by model">
        <thead>
          <tr className="border-b border-line">
            {["Model", "Done right", "Median time", "Cost per run"].map((h) => (
              <th key={h} scope="col" className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.model} className="border-b border-line last:border-b-0">
              <th scope="row" className={`${td} font-medium`}>
                {modelLabel(m.model)}
              </th>
              <td className={td}>
                {formatPercent(m.passRate)}
                <Sub>
                  {m.passed} of {m.runs}
                </Sub>
                <Sub>95% range {formatInterval(m.interval)}</Sub>
              </td>
              <td className={td}>{m.medianSeconds !== null ? formatSeconds(m.medianSeconds) : "not measured"}</td>
              <td className={td}>{m.medianCostUsd !== null ? formatUsd(m.medianCostUsd) : "not measured"}</td>
            </tr>
          ))}
        </tbody>
      </TableBox>
      <p className="mt-3 text-sm text-muted">
        The range says where the true rate could plausibly lie given this many runs. Even a perfect score only shows the rate is very likely high, not that it is 100%. Cost is an estimate from token prices in US dollars, not a bill.
      </p>
    </Section>
  );
}

function Detection({ data }: { data: DetectResults }) {
  return (
    <Section id="detection" title="Finding the booking system">
      <p className="mt-3 text-base text-muted">
        For real restaurants we work out which booking system their site uses, then open that booking page for the right day and group size. We labelled {data.sites} Zurich restaurant sites by hand and checked ({formatDate(data.date)}).
      </p>
      <div className="mt-8 grid gap-8 sm:grid-cols-3">
        <BigNumber value={`${data.right} of ${data.read}`} label="right system, among the sites we could read" note={data.read < data.sites ? `${data.sites - data.read} of ${data.sites} sites could not be read.` : undefined} />
        <BigNumber value={`${data.withLink} of ${data.withSystem}`} label="booking page found, when a system was found" />
        <div>
          <p className="text-base text-ink">What the sample looks like</p>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {data.labels.map((l) => (
              <li key={l.label}>
                {l.label}: {l.count}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

export default function ResultsPage() {
  const data = loadResults();
  const hasAnything = data.planner || data.booking.length > 0 || data.detect;
  return (
    <main className="mx-auto max-w-[760px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">How we measure</h1>
      <p className="mt-4 text-base text-muted">
        Somewhere Good plans with real places. These are the tests behind that claim: what we measured, on how many cases, and where it falls short. The numbers on this page are read from our test reports each time the site is built.
      </p>
      {!hasAnything && <p className="mt-10 text-base text-ink">No test reports are published yet.</p>}
      {data.planner && <Planner data={data.planner} />}
      {data.booking.length > 0 && <Booking models={data.booking} />}
      {data.detect && <Detection data={data.detect} />}

      <Section id="limits" title="What these numbers do not tell you">
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base text-muted">
          <li>The practice booking sites are ours, with clean markup, and small sets of tasks. They show the loop works, not how it would do on booking sites in the wild.</li>
          <li>The guard that refuses personal input and the final confirm is checked by its own tests. In these runs the model did not try to cross it, so the runs do not show how the guard copes under pressure.</li>
          <li>The guard decides from markers on the page. That fits our own sites and would not be safe on someone else&rsquo;s. This is one reason the helper is not pointed at real booking sites. The other is that their terms do not allow it.</li>
          <li>The sets are small. A change of a check or two is within run to run noise, so read the ranges and not only the headline.</li>
          <li>Opening hours and prices are Google&rsquo;s data as returned in the run, and they change.</li>
        </ul>
      </Section>
    </main>
  );
}
