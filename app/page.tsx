import type { CSSProperties } from "react";
import Link from "next/link";
import { GuestFeedback } from "@/components/landing/GuestFeedback";
import { OccasionCard } from "@/components/landing/OccasionCard";
import { FEEDBACK, feedbackToShow } from "@/lib/feedback";

const STEPS = [
  { title: "Say the occasion", text: "In your own words." },
  { title: "Check the details", text: "We fill in who, when and budget." },
  { title: "Get a real plan", text: "Real places from Google Maps." },
];

/** Stagger for the entrance animation. */
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export default function Home() {
  return (
    <main className="group/main relative mx-auto max-w-[960px] px-5 pb-20 pt-10 text-center sm:pt-16">
      <h1 className="animate-rise font-serif text-[clamp(52px,11vw,112px)] font-semibold leading-[0.92] tracking-[-1.5px] text-red" style={delay(0)}>
        Somewhere
        <br />
        Good
      </h1>
      <p className="animate-rise mt-4 font-serif text-[clamp(20px,3.4vw,30px)] text-red" style={delay(80)}>
        Your people <em className="px-[0.1em] align-[-0.1em] text-[1.5em] italic">&amp;</em> the perfect plan.
      </p>
      <p className="animate-rise mx-auto mb-10 mt-5 max-w-[520px] text-base text-muted" style={delay(160)}>
        Tell us what is happening and we plan it with real places from Google Maps.{" "}
        <Link href="/about" className="whitespace-nowrap text-red underline underline-offset-2">
          Find out more
        </Link>
      </p>

      <div className="animate-rise relative z-10" style={delay(240)}>
        <OccasionCard />
      </div>

      <section className="mx-auto mt-24 max-w-[760px] transition-opacity duration-200 group-has-[[aria-expanded=true]]/main:opacity-30 motion-reduce:transition-none sm:mt-28" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="t-heading animate-rise" style={delay(320)}>
          How it works
        </h2>
        <ol className="mt-6 grid gap-5 text-left sm:grid-cols-3 sm:gap-8 sm:text-center">
          {STEPS.map((s, i) => (
            <li key={s.title} className="animate-rise flex items-start gap-3 sm:flex-col sm:items-center sm:gap-2" style={delay(380 + i * 60)}>
              <span className="grid size-8 flex-none place-items-center rounded-full bg-red-soft text-sm font-semibold text-red">{i + 1}</span>
              <div>
                <p className="text-base font-semibold text-ink">{s.title}</p>
                <p className="text-sm text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <GuestFeedback shown={feedbackToShow(FEEDBACK, { isProduction: process.env.VERCEL_ENV === "production" })} />
    </main>
  );
}
