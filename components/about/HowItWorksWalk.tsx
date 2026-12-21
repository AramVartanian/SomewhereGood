"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, CloudSun, Footprints, MapPin, MessageSquareText, Search, ShieldCheck, X, type LucideIcon } from "lucide-react";

interface WalkStep {
  title: string;
  body: string;
  /** Real names and limits from the code, shown in the code font when they look like code. */
  facts: readonly string[];
  Icon: LucideIcon;
  picture: ReactNode;
}

const PIC_LINE = "flex items-center gap-2 rounded-control border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-white/90";

function AskPicture() {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-full border border-white/25 bg-white/10 p-1.5 pl-4 text-sm">
        <MapPin size={14} strokeWidth={1.5} aria-hidden="true" className="flex-none text-white/80" />
        <span className="text-white/90">Friday, four of us, dinner and a bar after, about 60 each</span>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        {["Friday", "4 people", "60 per person"].map((chip) => (
          <span key={chip} className="rounded-full bg-amber/90 px-2.5 py-1 font-medium text-white">
            {chip}
          </span>
        ))}
        <span className="px-1 py-1 text-white/60">read from the text, no model call</span>
      </div>
    </div>
  );
}

function SearchPicture() {
  return (
    <div className="space-y-2 font-mono text-[13px]">
      <p className={PIC_LINE}>
        <Search size={14} strokeWidth={1.5} aria-hidden="true" className="flex-none text-amber" /> search_places(&quot;wine bar, Lower East Side&quot;)
      </p>
      <p className={PIC_LINE}>
        <Search size={14} strokeWidth={1.5} aria-hidden="true" className="flex-none text-amber" /> search_places(&quot;dinner for four, Nolita&quot;)
      </p>
      <p className="px-1 pt-1 font-sans text-sm text-white/70">Weighing up 38 spots on rating, price and distance</p>
    </div>
  );
}

function ContextPicture() {
  return (
    <div className="space-y-2">
      <p className={PIC_LINE}>
        <CloudSun size={15} strokeWidth={1.5} aria-hidden="true" className="flex-none text-amber" /> Friday: 9 degrees, rain after 22:00
      </p>
      <p className={PIC_LINE}>
        <Footprints size={15} strokeWidth={1.5} aria-hidden="true" className="flex-none text-amber" /> 7 minutes on foot between the two stops
      </p>
      <p className="px-1 pt-1 text-sm text-white/70">So the second stop is indoors and close by.</p>
    </div>
  );
}

function CheckPicture() {
  return (
    <ul className="space-y-2">
      {[
        { name: "A restaurant Google returned", ok: true },
        { name: "A bar Google returned", ok: true },
        { name: "A place the model made up", ok: false },
      ].map((row) => (
        <li key={row.name} className={`${PIC_LINE} justify-between`}>
          <span>{row.name}</span>
          {row.ok ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
              <Check size={14} strokeWidth={2} aria-hidden="true" /> kept
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-300">
              <X size={14} strokeWidth={2} aria-hidden="true" /> dropped
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function PlanPicture() {
  return (
    <ol className="relative space-y-3 pl-6 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-white/20">
      {[
        { time: "19:30", what: "Dinner", note: "Reserve on the restaurant's site" },
        { time: "21:45", what: "Wine bar", note: "7 min walk" },
        { time: "23:30", what: "Late drinks", note: "Open until 2:00" },
      ].map((stop, i) => (
        <li key={stop.time} className="relative">
          <span className="absolute -left-6 top-0.5 grid size-[19px] place-items-center rounded-full bg-amber text-[11px] font-semibold text-white tabular-nums">{i + 1}</span>
          <p className="text-sm text-white">
            <span className="tabular-nums text-white/60">{stop.time}</span> {stop.what}
          </p>
          <p className="text-xs text-white/60">{stop.note}</p>
        </li>
      ))}
    </ol>
  );
}

/** What happens between typing a wish and getting a plan, in the order the server does it. */
const STEPS: readonly WalkStep[] = [
  {
    title: "You say what you feel like",
    body: "In your own words or with a few taps: who is coming, when, and roughly what it may cost. Day, group size and amount are read from your text by fixed rules, so you see them before anything runs.",
    facts: ["POST /api/plan", "10 plans per visitor an hour"],
    Icon: MessageSquareText,
    picture: <AskPicture />,
  },
  {
    title: "The agent searches Google Maps",
    body: "A language model works in a loop with tools. It decides what to look for, searches, reads the results and searches again until it has enough for a good night.",
    facts: ["note_needs", "search_places", "Up to 6 rounds"],
    Icon: Search,
    picture: <SearchPicture />,
  },
  {
    title: "It looks at the weather and the walk",
    body: "The forecast for your day and the walking time between places go into the same loop, so a rainy night gets an indoor second stop close by.",
    facts: ["Google Weather", "Google Routes"],
    Icon: CloudSun,
    picture: <ContextPicture />,
  },
  {
    title: "The server checks every place",
    body: "Every place in the plan must be one Google returned in this request. Anything else is dropped before the page sees it, so a place the model made up cannot reach you.",
    facts: ["present_plan", "placeId checked on the server"],
    Icon: ShieldCheck,
    picture: <CheckPicture />,
  },
  {
    title: "You get the plan, and its working",
    body: "Times, stops, a map and what the agent did on the way. Change it in the chat, save it, share it, take it as a PDF and open each restaurant's own booking page.",
    facts: ["Kept 30 days, a year once saved", "Share links are read only"],
    Icon: MapPin,
    picture: <PlanPicture />,
  },
];

/** A step becomes active while it crosses this band in the middle of the viewport. */
const ACTIVE_BAND = "-45% 0px -45% 0px";

function Facts({ facts }: { facts: readonly string[] }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
      {facts.map((fact) => (
        <li key={fact}>{/[_/]/.test(fact) ? <code className="rounded bg-red-soft px-1.5 py-0.5 font-mono text-[13px] text-ink">{fact}</code> : fact}</li>
      ))}
    </ul>
  );
}

function PictureCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`grain dot-grid overflow-hidden rounded-card bg-night p-5 text-white sm:p-6 ${className}`}>{children}</div>;
}

/**
 * How it works as a scroll walkthrough, after the pattern on the maker's other project sites.
 * On wide screens the steps scroll on the left while one picture on the right stays put and
 * switches to the step in focus, with a line that fills as you read. On narrow screens each
 * step shows its own picture inline.
 */
export function HowItWorksWalk() {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const steps = Array.from(list.querySelectorAll<HTMLElement>("[data-walk-step]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(Number(entry.target.getAttribute("data-walk-step")));
      },
      { rootMargin: ACTIVE_BAND },
    );
    steps.forEach((step) => observer.observe(step));

    let frame = 0;
    const update = () => {
      frame = 0;
      const bar = progressRef.current;
      if (!bar) return;
      const rect = list.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, (window.innerHeight / 2 - rect.top) / rect.height));
      bar.style.transform = `scaleY(${progress})`;
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  const current = STEPS[active];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:gap-12">
      <ol ref={listRef} className="space-y-10 lg:space-y-0">
        {STEPS.map((step, index) => (
          <li key={step.title} data-walk-step={index} data-active={index === active ? "true" : "false"} className="walk-step lg:flex lg:min-h-[52vh] lg:flex-col lg:justify-center">
            <p className="flex items-center gap-3 text-sm text-muted">
              <span className="grid size-9 place-items-center rounded-full border border-line bg-paper text-red">
                <step.Icon size={17} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="tabular-nums">
                {index + 1} / {STEPS.length}
              </span>
            </p>
            <h3 className="mt-4 text-[clamp(1.375rem,2.4vw,1.75rem)] font-semibold leading-tight tracking-[-0.02em] text-ink text-balance">{step.title}</h3>
            <p className="mt-3 max-w-[48ch] text-base leading-relaxed text-muted text-pretty">{step.body}</p>
            <Facts facts={step.facts} />
            <PictureCard className="mt-5 lg:hidden">{step.picture}</PictureCard>
          </li>
        ))}
      </ol>

      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-11rem)] flex gap-5">
          <div className="relative w-px self-stretch bg-line" aria-hidden="true">
            <div ref={progressRef} className="walk-progress absolute inset-0 origin-top bg-amber" />
          </div>
          <PictureCard className="flex h-[22rem] flex-1 flex-col justify-between">
            <div className="grid flex-1 items-center">
              {STEPS.map((step, index) => (
                <div key={step.title} data-active={index === active ? "true" : "false"} aria-hidden={index !== active} className="walk-picture col-start-1 row-start-1">
                  {step.picture}
                </div>
              ))}
            </div>
            <div className="flex items-end justify-between gap-4 pt-4">
              <p className="text-sm text-white/80">{current.title}</p>
              <span className="flex gap-1.5" aria-hidden="true">
                {STEPS.map((step, index) => (
                  <span key={step.title} className={`h-1.5 rounded-full transition-all duration-300 ${index === active ? "w-6 bg-white" : "w-1.5 bg-white/30"}`} />
                ))}
              </span>
            </div>
          </PictureCard>
        </div>
      </div>
    </div>
  );
}
