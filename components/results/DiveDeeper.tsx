"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import type { Plan } from "@/lib/plan/types";

export const DIVE_DEEPER_KEY = "sg:dive-deeper";

export interface DiveDeeperPrefill {
  searchId: string | null;
  request: string;
  summary: string;
}

function summarize(plan: Plan): string {
  return plan.sections.map((s) => `${s.heading}: ${s.places.map((p) => p.name).join(", ")}`).join("\n");
}

export function DiveDeeper({ plan, request }: { plan: Plan | null; request: string }) {
  const save = () => {
    const prefill: DiveDeeperPrefill = { searchId: plan?.searchId ?? null, request, summary: plan ? `${plan.title}\n${summarize(plan)}` : "" };
    try {
      sessionStorage.setItem(DIVE_DEEPER_KEY, JSON.stringify(prefill));
    } catch {
      // Storage can be unavailable (private mode); the form still works empty.
    }
    track("dive_deeper_click", { searchId: plan?.searchId ?? null });
  };

  return (
    <section className="my-10 rounded-[26px] bg-red px-7 py-9 text-center text-white">
      <h2 className="font-serif text-[clamp(28px,5vw,40px)] font-semibold">Want something more detailed?</h2>
      <p className="mx-auto mb-6 mt-2 max-w-[520px] opacity-90">
        Our team reviews your request and hand-curates a personal plan: bookings, timings, the hidden spots and a backup if plans change.
      </p>
      <Link
        href="/personal"
        onClick={save}
        className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 font-semibold text-red transition hover:bg-red-soft"
      >
        Dive deeper <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </Link>
    </section>
  );
}
