import Link from "next/link";
import { SearchBox } from "@/components/landing/SearchBox";

const STEPS = [
  { n: "01", title: "Tell us about your group", text: "Who's coming and how many" },
  { n: "02", title: "Share your preferences", text: "Budget, time, distance, mood" },
  { n: "03", title: "Get a real plan", text: "Free and instant. Want more? We'll plan it for you." },
];

export default function Home() {
  return (
    <main className="mx-auto max-w-[880px] px-5 pb-10 pt-9 text-center sm:pt-16">
      <h1 className="font-serif text-[clamp(52px,11vw,112px)] font-semibold leading-[0.92] tracking-[-1.5px] text-red">
        Somewhere
        <br />
        Good
      </h1>
      <p className="mt-4 font-serif text-[clamp(20px,3.4vw,30px)] text-red">
        Your people <em className="px-[0.1em] align-[-0.1em] text-[1.5em] italic">&amp;</em> the perfect plan.
      </p>
      <p className="mx-auto mb-8 mt-6 max-w-[520px] text-[17px] text-muted">
        A coffee, a date, a night out, parents in town or three days in Barcelona. Say what you want, who you&apos;re with and what you want
        to spend. We find real places on Google Maps.
      </p>

      <SearchBox />

      <p className="mt-6 text-sm text-muted">
        Not sure what to type?{" "}
        <Link href="/quiz" className="text-red underline-offset-2 hover:underline">
          Answer a few quick questions
        </Link>
      </p>

      <div className="mt-14 grid gap-3.5 text-left sm:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.n} className="rounded-[18px] border border-line bg-paper p-5">
            <b className="block font-serif text-[28px] text-red">{s.n}</b>
            {s.title}
            <br />
            <span className="text-sm text-muted">{s.text}</span>
          </div>
        ))}
      </div>
    </main>
  );
}
