import type { ReactNode } from "react";
import { ArrowDown, Check } from "lucide-react";
import { Stars } from "@/components/Stars";
import { averageStars, FEEDBACK } from "@/lib/feedback";
import { ANCHORS, OBJECTIONS, OUTCOMES, PERSONAL_PRICE_CHF } from "@/lib/personalOffer";

/** The same large accent button after every section, all leading to the request form. */
export function OfferCta() {
  return (
    <div className="mt-8 text-center">
      <a
        href="#request"
        className="press inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-control bg-red px-9 text-lg font-semibold text-white shadow-[var(--shadow-card)] transition-colors hover:bg-red-dark sm:w-auto"
      >
        Get my personal plan <ArrowDown size={20} strokeWidth={1.5} aria-hidden="true" />
      </a>
      <p className="mt-2 text-sm text-muted">CHF {PERSONAL_PRICE_CHF} once. One round of changes included.</p>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-line py-12">
      <h2 id={id} className="t-heading text-center">
        {title}
      </h2>
      <div className="mt-6">{children}</div>
      <OfferCta />
    </section>
  );
}

export function OfferHero() {
  return (
    <header className="pb-12 pt-6 text-center">
      <span className="inline-block rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-muted">Personal plan</span>
      <h1 className="mx-auto mt-4 max-w-[560px] t-title">Your visitors get a perfect weekend. You get to enjoy it.</h1>
      <p className="mx-auto mt-3 max-w-[480px] text-muted">
        Someone who lives in Zurich plans every hour for your group, books what can be booked and adds a backup. You just show up.
      </p>
      <OfferCta />
    </header>
  );
}

export function OutcomesSection() {
  return (
    <Section id="offer-outcomes" title="What changes for you">
      <ul className="grid gap-3 sm:grid-cols-2">
        {OUTCOMES.map((o) => (
          <li key={o.title} className="flex gap-3 rounded-card border border-line bg-paper p-4">
            <Check size={20} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 flex-none text-red" />
            <div>
              <p className="font-semibold text-ink">{o.title}</p>
              <p className="mt-0.5 text-sm text-muted">{o.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function PriceSection() {
  return (
    <Section id="offer-price" title={`CHF ${PERSONAL_PRICE_CHF}, once`}>
      <dl className="mx-auto max-w-[460px] divide-y divide-line rounded-card border border-line bg-paper">
        {ANCHORS.map((a) => (
          <div key={a.label} className="flex items-baseline justify-between gap-4 px-4 py-3 text-muted">
            <dt>{a.label}</dt>
            <dd className="whitespace-nowrap line-through decoration-muted/50">{a.value}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 bg-red-soft px-4 py-3.5">
          <dt className="font-semibold text-ink">Your personal plan</dt>
          <dd className="whitespace-nowrap font-serif text-2xl font-semibold text-red">CHF {PERSONAL_PRICE_CHF}</dd>
        </div>
      </dl>
    </Section>
  );
}

export function ProofSection() {
  const average = averageStars(FEEDBACK);
  if (average === null) return null;
  return (
    <Section id="offer-proof" title="What guests say">
      <p className="flex items-center justify-center gap-2 text-sm text-muted">
        <Stars value={average} size={18} />
        <span>
          <strong className="font-semibold text-ink">{average.toFixed(1)}</strong> out of 5 from {FEEDBACK.length} guests
        </span>
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {FEEDBACK.map((q) => (
          <li key={q.name} className="rounded-card border border-line bg-paper p-4">
            <Stars value={q.stars} />
            <blockquote className="mt-2 font-serif italic leading-snug text-ink">&ldquo;{q.quote}&rdquo;</blockquote>
            <p className="mt-2 text-xs text-muted">
              <span className="font-semibold text-ink">{q.name}</span>
              {q.age !== null && `, ${q.age}`}
            </p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function ObjectionsSection() {
  return (
    <Section id="offer-questions" title="Before you ask">
      <dl className="mx-auto max-w-[520px] space-y-5">
        {OBJECTIONS.map((o) => (
          <div key={o.question}>
            <dt className="font-semibold text-ink">{o.question}</dt>
            <dd className="mt-1 text-muted">{o.answer}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
