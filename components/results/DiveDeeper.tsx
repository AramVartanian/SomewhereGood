"use client";

import { ArrowRight } from "lucide-react";
import { track } from "@/lib/analytics";
import type { Plan } from "@/lib/plan/types";
import { NEWSLETTER_URL } from "@/lib/siteMenu";

export function DiveDeeper({ plan }: { plan: Plan | null }) {
  const save = () => {
    track("dive_deeper_click", { searchId: plan?.searchId ?? null });
  };

  return (
    <section className="my-10 rounded-card bg-red px-7 py-9 text-center text-white">
      <h2 className="t-heading-on-red">Want something more detailed?</h2>
      <p className="mx-auto mb-6 mt-2 max-w-[520px] text-white">
        Our team reviews your request and hand-curates a personal plan: bookings, timings, the hidden spots and a backup if plans change.
      </p>
      <a
        href={NEWSLETTER_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={save}
        className="inline-flex items-center gap-2 rounded-control bg-white px-7 py-3.5 font-semibold text-red transition hover:bg-red-soft"
      >
        Dive deeper <ArrowRight size={18} strokeWidth={1.5} aria-hidden="true" />
      </a>
    </section>
  );
}
