import type { CSSProperties } from "react";
import { SearchBox } from "@/components/landing/SearchBox";

const STEPS = [
  { title: "Pick the basics", text: "Where, who is coming, when and what you want to spend." },
  { title: "Say what you want", text: "A coffee, a date, a night out or three days away." },
  { title: "Get a real plan", text: "Real places on Google Maps, free and instant." },
];

/** Stagger for the entrance animation. */
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

export default function Home() {
  return (
    <main className="mx-auto max-w-[960px] px-5 pb-20 pt-10 text-center sm:pt-16">
      <h1 className="animate-rise font-serif text-[clamp(52px,11vw,112px)] font-semibold leading-[0.92] tracking-[-1.5px] text-red" style={delay(0)}>
        Somewhere
        <br />
        Good
      </h1>
      <p className="animate-rise mt-4 font-serif text-[clamp(20px,3.4vw,30px)] text-red" style={delay(80)}>
        Your people <em className="px-[0.1em] align-[-0.1em] text-[1.5em] italic">&amp;</em> the perfect plan.
      </p>
      <p className="animate-rise mx-auto mb-10 mt-5 max-w-[520px] text-base text-muted" style={delay(160)}>
        Friends or family in town? Tell us the basics and what you feel like. We plan it with real places from Google Maps.
      </p>

      <div className="animate-rise" style={delay(240)}>
        <SearchBox />
      </div>

      <section className="mt-20" aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="animate-rise font-serif text-[28px] font-semibold text-red" style={delay(320)}>
          How it works
        </h2>
        <ol className="mt-8 grid gap-4 text-left sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="animate-rise rounded-3xl border border-line bg-paper p-6 shadow-[var(--shadow-card)]" style={delay(380 + i * 60)}>
              <span className="grid size-8 place-items-center rounded-full bg-red-soft text-sm font-semibold text-red">{i + 1}</span>
              <p className="mt-4 text-base font-semibold text-ink">{s.title}</p>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
