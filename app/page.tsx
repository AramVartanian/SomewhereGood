import type { CSSProperties } from "react";
import Link from "next/link";
import { GuestFeedback } from "@/components/landing/GuestFeedback";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { LandingActions } from "@/components/landing/LandingActions";
import { FEEDBACK, feedbackToShow } from "@/lib/feedback";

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
      <p className="animate-rise mx-auto mb-9 mt-5 max-w-[460px] text-base text-muted" style={delay(160)}>
        Friends or family in town? We plan it with real places from Google Maps.{" "}
        <Link href="/about" className="whitespace-nowrap text-red underline underline-offset-2">
          Find out more
        </Link>
      </p>

      <div className="animate-rise" style={delay(240)}>
        <LandingActions />
      </div>
      <div className="animate-rise" style={delay(320)}>
        <HowItWorks />
      </div>

      <GuestFeedback shown={feedbackToShow(FEEDBACK, { isProduction: process.env.VERCEL_ENV === "production" })} />
    </main>
  );
}
