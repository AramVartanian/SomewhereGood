import type { Metadata } from "next";
import { jsonLdScript, pageMetadata, personJsonLd } from "@/lib/seo";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Globe } from "lucide-react";
import { HowItWorksWalk } from "@/components/about/HowItWorksWalk";
import { GithubMark } from "@/components/GithubMark";
import { LinkedinMark } from "@/components/LinkedinMark";
import { contactEmail } from "@/lib/legal";
import { HANDLES, LINKS, MAKER } from "@/lib/links";

export const metadata: Metadata = pageMetadata({
  title: "About: an AI agent that plans real nights out",
  description:
    "What Somewhere Good is, how its agent plans a day out from real Google Maps places, who made it, and answers to common questions.",
  path: "/about",
});

const LINK = "text-red underline underline-offset-2";

function WebsiteMark({ className }: { className: string }) {
  return <Globe className={className} strokeWidth={1.5} aria-hidden="true" />;
}

/** The maker's own profiles, with the handle each leads to, so nobody expects this site's code behind them. */
const PROFILES = [
  { href: LINKS.personalSite, label: "My website", handle: HANDLES.site, Mark: WebsiteMark },
  { href: LINKS.linkedin, label: "LinkedIn", handle: HANDLES.linkedin, Mark: LinkedinMark },
  { href: LINKS.githubProfile, label: "GitHub profile", handle: HANDLES.github, Mark: GithubMark },
] as const;
const PHOTO_SOURCE = "https://unsplash.com/photos/city-skyline-illuminated-at-dusk-with-calm-water-reflection-5wDq-27_zKI";

const STACK = ["Next.js", "TypeScript", "Tool use with a language model", "Google Places, Routes, Weather", "Upstash Redis", "Neon Postgres", "Vercel"] as const;

interface Question {
  q: string;
  a: ReactNode;
}

const QUESTIONS: Question[] = [
  { q: "Is it free?", a: <p>Yes. Making a plan and changing it in the chat is free. There is nothing to buy.</p> },
  {
    q: "Where do the places come from?",
    a: <p>Every place, rating, photo and opening time comes from Google Maps when you plan. A place Google did not return is never shown.</p>,
  },
  {
    q: "Does it book tables?",
    a: <p>No. Reserve opens the restaurant&rsquo;s own booking page, set to your day and group size where their system allows it. Nothing is booked until you confirm there.</p>,
  },
  {
    q: "Can I change a plan?",
    a: <p>Yes. Pick from the suggestions, write what you want different, or change who, when and budget above the plan. Earlier versions stay, so you can go back.</p>,
  },
  {
    q: "Where are my plans?",
    a: (
      <p>
        On{" "}
        <Link href="/plans" className={LINK}>
          Your plans
        </Link>
        . Every plan is kept for 30 days, a saved one for a year, and you can delete each of them. The list lives in your browser, so on another device you need the share link.
      </p>
    ),
  },
  {
    q: "What does the heart do?",
    a: (
      <p>
        It saves a place to{" "}
        <Link href="/places" className={LINK}>
          Your places
        </Link>
        . The agent also keeps it when you change the plan it is in.
      </p>
    ),
  },
  {
    q: "Does a person make my plan?",
    a: (
      <p>
        No. The agent makes every plan. Requests and plans are saved to see what works and what does not; the{" "}
        <Link href="/privacy" className={LINK}>
          privacy page
        </Link>{" "}
        lists what is kept.
      </p>
    ),
  },
];

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="scroll-mt-24 border-t border-line pt-12">
      <h2 id={`${id}-title`} className="t-heading">
        {title}
      </h2>
      {intro && <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function HowItWorks() {
  return (
    <>
      <HowItWorksWalk />
      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-paper p-5">
        <div>
          <p className="text-sm font-semibold text-ink">Built with</p>
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Built with">
            {STACK.map((item) => (
              <li key={item} className="rounded-full bg-red-soft px-3 py-1 text-sm text-ink">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <Link href="/results" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-red hover:underline">
          How well it holds up: the agent evaluation <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
        </Link>
      </div>
    </>
  );
}

function WhoMadeIt() {
  return (
    <div className="grain dot-grid overflow-hidden rounded-card bg-night p-6 text-white sm:p-8">
      <p className="t-heading text-white">Designed and built by {MAKER}.</p>
      <p className="mt-3 max-w-[56ch] text-base leading-relaxed text-white/80">
        I wanted to know whether an agent can plan a good day out without making places up, so I built one that shows its work.
      </p>
      <ul className="mt-6 grid gap-2.5 sm:grid-cols-3" aria-label={`${MAKER} elsewhere`}>
        {PROFILES.map(({ href, label, handle, Mark }) => (
          <li key={label}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${MAKER}: ${label} (opens in a new tab)`}
              className="press group flex min-h-16 items-center gap-3 rounded-control border border-white/15 bg-white/[0.06] px-4 py-3 transition-colors hover:border-white/40 hover:bg-white/10"
            >
              <Mark className="size-5 flex-none text-white" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">{label}</span>
                <span className="block truncate text-xs text-white/60">{handle}</span>
              </span>
              <ArrowUpRight
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className="ml-auto flex-none text-white/50 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-white/60">
        Photo of Manhattan at dusk by{" "}
        <a href={PHOTO_SOURCE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">
          Uran Wang on Unsplash
        </a>
        .
      </p>
    </div>
  );
}

function Help() {
  const email = contactEmail();
  return (
    <>
      <div className="divide-y divide-line rounded-card border border-line bg-paper">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className="group px-5">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
              {q}
              <span aria-hidden="true" className="text-xl font-normal leading-none text-muted transition-transform group-open:rotate-45 motion-reduce:transition-none">
                +
              </span>
            </summary>
            <div className="pb-5 text-base leading-relaxed text-muted">{a}</div>
          </details>
        ))}
      </div>
      {email && (
        <p className="mt-5 text-base">
          Anything else? Write to{" "}
          <a href={`mailto:${email}`} className={LINK}>
            {email}
          </a>
          .
        </p>
      )}
    </>
  );
}

export default function AboutPage() {
  return (
    <main className="relative mx-auto w-full max-w-[960px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      {/* Structured data for search engines: who made the site. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(personJsonLd()) }} />
      <section id="what" aria-labelledby="what-title" className="scroll-mt-24 pb-12">
        <h1 className="t-title">About Somewhere Good</h1>
        <h2 id="what-title" className="sr-only">
          What it is
        </h2>
        <p className="mt-4 max-w-[60ch] text-lg leading-relaxed text-ink">
          An agent that plans a good day or night out from real places on Google Maps, and shows you what it did along the way.
        </p>
      </section>
      <div className="space-y-12">
        <Section id="how" title="How it works" intro="Five steps, each one real work on the server, not a show.">
          <HowItWorks />
        </Section>
        <Section id="who" title="Who made it">
          <WhoMadeIt />
        </Section>
        <Section id="help" title="Questions">
          <Help />
        </Section>
      </div>
    </main>
  );
}
