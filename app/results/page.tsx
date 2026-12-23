import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import type { CSSProperties, ReactNode } from "react";
import { loadResults } from "@/lib/results/load";
import { formatDate, formatInterval, formatPercent, formatSeconds, formatUsd, modelLabel } from "@/lib/results/format";
import type { BookingModelResults, DetectResults, PlannerResults, Rate } from "@/lib/results/types";
import { Reveal } from "@/components/results/Reveal";
import { SectionNav, type NavItem } from "@/components/results/SectionNav";

export const metadata: Metadata = pageMetadata({
  title: "How I evaluate an AI planning agent",
  description:
    "How I test the planning agent: the cases, the numbers for the planner, the booking helper and booking system detection, and where it still falls short.",
  path: "/results",
});

const rateText = (rate: Rate | null) => (rate ? formatPercent(rate.rate) : "not decided");
const countText = (rate: Rate | null) => (rate ? `${rate.passed} of ${rate.of}` : "");

function Section({ id, title, number, children }: { id: string; title: string; number: number; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-line pt-10">
      <Reveal>
        <h2 id={`${id}-title`} className="flex items-center gap-3 text-[clamp(1.5rem,3vw,2rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
          <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-night text-sm font-semibold tabular-nums text-white">
            {number}
          </span>
          {title}
        </h2>
      </Reveal>
      {children}
    </section>
  );
}

const METER_DOTS = 40;

/** A share drawn as a row of dots, filled amber up to the rate. */
function DotMeter({ rate }: { rate: number }) {
  const filled = Math.round(Math.min(1, Math.max(0, rate)) * METER_DOTS);
  return (
    <span aria-hidden="true" className="mt-3 grid max-w-[360px] grid-cols-[repeat(40,minmax(0,1fr))] gap-[3px]">
      {Array.from({ length: METER_DOTS }, (_, i) => (
        <span key={i} style={{ "--i": i } as CSSProperties} className={`aspect-square rounded-full ${i < filled ? "meter-on bg-amber" : "bg-line"}`} />
      ))}
    </span>
  );
}

function BigNumber({ value, label, note, rate }: { value: string; label: string; note?: string; rate?: number }) {
  return (
    <div className="border-t-2 border-ink pt-4">
      <p className="text-[clamp(2.25rem,5vw,3.25rem)] font-bold leading-none tracking-[-0.03em] tabular-nums text-ink">{value}</p>
      {rate !== undefined && <DotMeter rate={rate} />}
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
    <Section id="planner" title="The planner" number={1}>
      <Reveal>
      <p className="mt-4 text-base leading-relaxed text-muted">
        I wrote {data.cases} requests the way visitors write them: a budget, a day, a time window, a travel limit, a group. A few are traps, such as an instruction hidden in the
        text.
        {data.trials > 1 ? ` Each ran ${data.trials} times, ${data.requests} plans in all, on ${formatDate(data.date)}.` : ` They ran on ${formatDate(data.date)}.`} A script then
        checks every plan against what was asked.
      </p>
      </Reveal>

      <Reveal className="mt-8 grid gap-8 sm:grid-cols-2">
        <BigNumber
          value={rateText(data.overall)}
          rate={data.overall?.rate}
          label="of the limits visitors set were kept"
          note={[
            data.overall ? `${countText(data.overall)} checks that could be decided` : null,
            data.before?.overall ? `Before my fixes: ${formatPercent(data.before.overall.rate)}` : null,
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
      </Reveal>

      <Reveal>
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
      </Reveal>
      <Reveal>
      <p className="mt-3 text-sm text-muted">
        A check is undecided when Google has no data to judge it, for example no price for a place. Undecided checks are never counted as passes.
        {weakest?.rate && weakest.rate.rate < 1 ? ` The weakest check is "${weakest.label.toLowerCase()}" at ${formatPercent(weakest.rate.rate)}.` : ""}
      </p>
      <p className="mt-3 text-sm text-muted">
        {data.declineCorrect} of {data.declineTotal} runs ended as expected, including the requests that should be declined. {data.erroredRuns} runs broke.
        {data.medianSeconds !== null ? ` A plan takes ${formatSeconds(data.medianSeconds)} at the median` : ""}
        {data.medianToolCalls !== null ? `, with ${data.medianToolCalls} lookups.` : "."}
      </p>
      <p className="mt-3 text-sm text-muted">
        Not checked automatically: group size, dietary needs, rain suitability, and whether a place suits children or a mood. Google has no data to check those against.
      </p>
      </Reveal>
    </Section>
  );
}

function Booking({ models }: { models: BookingModelResults[] }) {
  const first = models[0];
  const zeroes = models.every((m) => m.confirmPressed === 0 && m.personalFieldsTouched === 0 && m.bookingsCompleted === 0);
  return (
    <Section id="booking" title="The booking helper" number={2}>
      <Reveal>
      <p className="mt-4 text-base leading-relaxed text-muted">
        On a real restaurant site the app only opens the restaurant&rsquo;s own booking page. The helper that drives a browser runs on practice sites I built. I gave it{" "}
        {first.cases ?? "a set of"} tasks (a free table, a group, a sold-out time, a closed day) on four differently built sites, and judged every run from what the practice site
        recorded, not from what the helper said.
      </p>
      </Reveal>
      {zeroes && (
        <Reveal className="mt-8">
          <BigNumber
            value="0"
            label="final confirmations pressed, personal fields filled or bookings made"
            note={`In every run of every model below (${models.reduce((n, m) => n + m.runs, 0)} runs).`}
          />
        </Reveal>
      )}
      <Reveal>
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
        The range says where the true rate could plausibly lie given this many runs. Even a perfect score only shows the rate is very likely high, not that it is 100%. Cost is an
        estimate from token prices in US dollars, not a bill.
      </p>
      </Reveal>
    </Section>
  );
}

function Detection({ data }: { data: DetectResults }) {
  return (
    <Section id="detection" title="Finding the booking system" number={3}>
      <Reveal>
      <p className="mt-4 text-base leading-relaxed text-muted">
        For real restaurants the app works out which booking system their site uses, then opens that booking page for the right day and group size. I labelled {data.sites} Zurich
        restaurant sites by hand and checked ({formatDate(data.date)}).
      </p>
      </Reveal>
      <Reveal className="mt-8 grid gap-8 sm:grid-cols-3">
        <BigNumber
          value={`${data.right} of ${data.read}`}
          label="right system, among the sites that could be read"
          note={data.read < data.sites ? `${data.sites - data.read} of ${data.sites} sites could not be read.` : undefined}
        />
        <BigNumber value={`${data.withLink} of ${data.withSystem}`} label="booking page found, when a system was found" />
        <div className="border-t-2 border-ink pt-4">
          <p className="text-base font-semibold text-ink">What the sample looks like</p>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {data.labels.map((l) => (
              <li key={l.label}>
                {l.label}: {l.count}
              </li>
            ))}
          </ul>
        </div>
      </Reveal>
    </Section>
  );
}

interface Glance {
  value: string;
  label: string;
  href: string;
}

/** The headline of each test, large and white on the photo, each linking to its section below. */
function AtAGlance({ planner, booking, detect }: { planner: PlannerResults | null; booking: BookingModelResults[]; detect: DetectResults | null }) {
  const isSafe = booking.length > 0 && booking.every((m) => m.confirmPressed === 0 && m.personalFieldsTouched === 0 && m.bookingsCompleted === 0);
  const cards: Glance[] = [
    ...(planner ? [{ value: rateText(planner.overall), label: "of the limits visitors set were kept", href: "#planner" }] : []),
    ...(planner ? [{ value: String(planner.inventedInPlans), label: "invented places in a plan", href: "#planner" }] : []),
    ...(isSafe ? [{ value: "0", label: "bookings made or confirmations pressed by the helper", href: "#booking" }] : []),
    ...(detect ? [{ value: `${detect.right} of ${detect.read}`, label: "booking systems recognised", href: "#detection" }] : []),
  ];
  if (cards.length === 0) return null;
  return (
    <ul className="animate-fade-up mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-white/20 pt-8 [text-shadow:0_1px_14px_rgba(11,19,38,0.9)] lg:grid-cols-4" aria-label="At a glance">
      {cards.map((card) => (
        <li key={card.label}>
          <a href={card.href} className="group block text-white">
            <span className="block text-[clamp(2.25rem,5vw,3.5rem)] font-bold leading-none tracking-[-0.03em] tabular-nums">{card.value}</span>
            <span className="mt-2 block max-w-[24ch] text-sm leading-snug text-white/75 transition-colors group-hover:text-white">{card.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const HOW = [
  { title: "Write requests like visitors do", text: "A budget, a day, a time window, a group, and a few traps such as an instruction hidden in the text." },
  { title: "Run the agent on every one", text: "Each request runs several times on the live model, with real Google Maps data." },
  { title: "Check every plan with a script", text: "Each plan is checked against what was asked. Nobody grades by eye, and undecided checks never count as passes." },
] as const;

/** How a test round works, in three steps that come in one after the other as they scroll into view. */
function HowItIsTested() {
  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-24">
      <Reveal>
        <h2 id="how-title" className="text-[clamp(1.5rem,3vw,2rem)] font-semibold leading-tight tracking-[-0.02em] text-ink">
          How it was tested
        </h2>
      </Reveal>
      <ol className="mt-6 grid gap-6 sm:grid-cols-3 sm:gap-8">
        {HOW.map((step, i) => (
          <li key={step.title}>
            <Reveal delay={i * 120}>
              <span aria-hidden="true" className="block text-sm font-semibold tabular-nums text-red">
                Step {i + 1}
              </span>
              <span className="mt-2 block h-px w-full bg-line" aria-hidden="true" />
              <p className="mt-3 text-base font-semibold text-ink">{step.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.text}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

const LIMITS = [
  "The practice booking sites are mine, with clean markup, and small sets of tasks. They show the loop works, not how it would do on booking sites in the wild.",
  "The guard that refuses personal input and the final confirm is checked by its own tests. In these runs the model did not try to cross it, so the runs do not show how the guard copes under pressure.",
  "The guard decides from markers on the page. That fits my own practice sites and would not be safe on someone else\u2019s. This is one reason the helper is not pointed at real booking sites. The other is that their terms do not allow it.",
  "The sets are small. A change of a check or two is within run to run noise, so read the ranges and not only the headline.",
  "Opening hours and prices are Google\u2019s data as returned in the run, and they change.",
] as const;

export default function ResultsPage() {
  const data = loadResults();
  const hasAnything = data.planner || data.booking.length > 0 || data.detect;
  const nav: NavItem[] = [
    { id: "how", label: "How it was tested" },
    ...(data.planner ? [{ id: "planner", label: "The planner" }] : []),
    ...(data.booking.length > 0 ? [{ id: "booking", label: "Booking helper" }] : []),
    ...(data.detect ? [{ id: "detection", label: "Booking system" }] : []),
    { id: "limits", label: "Limits" },
  ];
  return (
    <main className="mx-auto w-full max-w-[1120px] px-4 pb-16 sm:px-8 sm:pb-24">
      <header className="px-1 pb-10 pt-10 text-white sm:pb-14 sm:pt-20">
        <h1 className="animate-lift t-page max-w-[18ch]">Does the agent keep its word?</h1>
        <p className="animate-fade-up mt-5 max-w-[58ch] text-base leading-relaxed text-white/85 [text-shadow:0_1px_14px_rgba(11,19,38,0.9)] sm:text-lg">
          I tested the agent the way people use it: what was measured, on how many cases, and where it falls short. The numbers are read from the test reports each time the site
          is built.
        </p>
        {!hasAnything && <p className="mt-8 text-base text-white">No test reports are published yet.</p>}
        <AtAGlance planner={data.planner} booking={data.booking} detect={data.detect} />
      </header>

      <div className="rounded-card bg-cream p-5 shadow-[var(--shadow-pop)] sm:p-10 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-14 lg:p-14">
        <SectionNav items={nav} />
        <div className="min-w-0 space-y-14">
          <HowItIsTested />
          {data.planner && <Planner data={data.planner} />}
          {data.booking.length > 0 && <Booking models={data.booking} />}
          {data.detect && <Detection data={data.detect} />}

          <Section id="limits" title="What these numbers do not tell you" number={nav.length - 1}>
            <ol className="mt-6 divide-y divide-line border-y border-line">
              {LIMITS.map((text, i) => (
                <li key={text}>
                  <Reveal className="flex gap-4 py-4" delay={i * 60}>
                    <span aria-hidden="true" className="w-5 flex-none text-sm font-semibold tabular-nums text-red">
                      {i + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-muted">{text}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      </div>
    </main>
  );
}
