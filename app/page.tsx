import type { CSSProperties } from "react";
import Link from "next/link";
import { SearchBox } from "@/components/landing/SearchBox";

const STEPS = [
  { n: "I", title: "Tell us about your group", text: "Who is coming, and how many." },
  { n: "II", title: "Share your preferences", text: "Budget, time, distance and mood." },
  { n: "III", title: "Get a real plan", text: "Free and instant. Want more? We plan it for you." },
];

/** Stagger for the entrance animation. */
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export default function Home() {
  return (
    <main className="pb-16">
      <section className="hero mx-3 mt-3 rounded-[32px] px-5 pb-10 pt-12 text-center sm:mx-6 sm:mt-6 sm:px-10 sm:pb-14 sm:pt-20">
        <div className="hero-backdrop" aria-hidden="true">
          <div className="hero-layer hero-glow" />
          <div className="hero-layer hero-flutes" />
          <div className="hero-layer hero-grain" />
        </div>
        <p className="animate-rise text-[10px] font-medium uppercase tracking-[0.22em] text-gold-soft sm:text-[11px] sm:tracking-[0.32em]" style={delay(0)}>
          A planning concierge for your guests
        </p>
        <h1
          className="animate-rise mt-5 font-serif text-[clamp(50px,11vw,116px)] font-semibold leading-[0.9] tracking-[-1.5px] text-paper"
          style={delay(80)}
        >
          Somewhere
          <br />
          <i className="font-medium text-gold-soft">Good</i>
        </h1>
        <p className="animate-rise mt-5 font-serif text-[clamp(20px,3.2vw,28px)] text-paper/90" style={delay(160)}>
          Your people <em className="px-[0.1em] align-[-0.1em] text-[1.5em] italic text-gold">&amp;</em> the perfect plan.
        </p>
        <p className="animate-rise mx-auto mb-9 mt-5 max-w-[500px] text-[16px] leading-relaxed text-paper/85" style={delay(240)}>
          A coffee, a date, a night out, parents in town or three days in Barcelona. Say what you want, who you&apos;re with and what you want to
          spend. We find real places on Google Maps.
        </p>

        <div className="animate-rise" style={delay(340)}>
          <SearchBox />
        </div>

        <p className="animate-rise mt-7 text-sm text-paper/80" style={delay(440)}>
          Not sure what to type?{" "}
          <Link href="/quiz" className="text-gold-soft underline decoration-gold/50 underline-offset-4 transition-colors hover:text-paper">
            Answer a few quick questions
          </Link>
        </p>
      </section>

      <section className="mx-auto mt-16 max-w-[960px] px-5" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="animate-rise text-center text-[11px] font-medium uppercase tracking-[0.32em] text-muted" style={delay(520)}>
          How it works
        </h2>
        <div className="gold-rule mx-auto mt-4 w-24" />
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.n}
              className="animate-rise rounded-[22px] border border-line/80 bg-paper/80 p-6 text-left shadow-[0_1px_0_rgba(255,255,255,0.8)_inset,0_18px_40px_-28px_rgba(92,16,24,0.35)] backdrop-blur-sm"
              style={delay(600 + i * 70)}
            >
              <span className="font-serif text-[30px] italic leading-none text-red">{s.n}</span>
              <p className="mt-4 font-serif text-xl text-ink">{s.title}</p>
              <p className="mt-1.5 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
