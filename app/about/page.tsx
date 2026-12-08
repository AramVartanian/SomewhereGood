import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Mail } from "lucide-react";
import { contactEmail } from "@/lib/legal";
import { ABOUT_SECTIONS, NEWSLETTER_URL } from "@/lib/siteMenu";

export const metadata: Metadata = {
  title: "About | Somewhere Good",
  description: "Why we plan days out in Zurich with real places, who makes the personal plans, and answers to common questions.",
};

/*
 * Draft copy, written from what the product does. The team replaces the mission,
 * team and why texts with their own words; the help answers describe the site as it works today.
 */
const COPY: Record<string, ReactNode> = {
  mission: (
    <p>
      When friends or family come to Zurich, the hard part is not finding places. It is fitting the right ones into one good day: the right
      people, the right time, the right budget. We make that plan for you, with real places from Google Maps, in about a minute.
    </p>
  ),
  team: (
    <p>
      We are based in Zurich. The free plans are made by our planner from real Google Maps places. The personal plans are made by our team by
      hand: we look at each place, book what can be booked and add a backup in case plans change.
    </p>
  ),
  why: (
    <p>
      Hosting people you love should feel like time together, not an evening of searching and comparing. A plan you can share with everyone
      coming, that says what it costs and where to book, leaves more time for the people.
    </p>
  ),
};

interface Question {
  q: string;
  a: ReactNode;
}

const QUESTIONS: Question[] = [
  { q: "Is it free?", a: <p>Yes. Making a plan and changing it in the chat is free. Only the personal plan made by our team is a paid service.</p> },
  {
    q: "Where do the places come from?",
    a: <p>Every place, rating, photo and opening time comes from Google Maps when you plan. We never show a place Google did not return.</p>,
  },
  {
    q: "Do you book the tables for me?",
    a: (
      <p>
        Not with a free plan: Reserve opens the restaurant&rsquo;s own booking page, set to your day and group size where their system allows it, and nothing is booked until you confirm there. With a personal plan, our team books for you.
      </p>
    ),
  },
  { q: "Can I change a plan?", a: <p>Yes. Write in the chat what you want different, or change who, when and budget in the settings above the plan.</p> },
  {
    q: "I want someone to plan it for me.",
    a: (
      <p>
        Ask for a{" "}
        <Link href="/personal" className="text-red underline underline-offset-2">
          personal plan
        </Link>{" "}
        and our team makes it by hand.
      </p>
    ),
  },
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="scroll-mt-24 border-t border-line pt-10 first:border-t-0 first:pt-0">
      <h2 id={`${id}-title`} className="t-heading">
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-base leading-relaxed text-ink">{children}</div>
    </section>
  );
}

function Help() {
  const email = contactEmail();
  return (
    <>
      <dl className="space-y-5">
        {QUESTIONS.map(({ q, a }) => (
          <div key={q}>
            <dt className="font-semibold">{q}</dt>
            <dd className="mt-1 text-muted">{a}</dd>
          </div>
        ))}
      </dl>
      {email && (
        <p>
          Anything else? Write to us at{" "}
          <a href={`mailto:${email}`} className="text-red underline underline-offset-2">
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
    <main className="mx-auto max-w-[680px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">About Somewhere Good</h1>
      <div className="mt-10 space-y-10">
        {ABOUT_SECTIONS.map(({ id, title }) => (
          <Section key={id} id={id} title={title}>
            {id === "help" ? <Help /> : COPY[id]}
          </Section>
        ))}
      </div>
      <a
        href={NEWSLETTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-12 inline-flex items-center gap-2 rounded-control border border-red px-4 py-2.5 text-sm font-semibold text-red transition hover:bg-red-soft"
      >
        <Mail size={16} strokeWidth={1.5} aria-hidden="true" /> Subscribe to our newsletter
      </a>
    </main>
  );
}
