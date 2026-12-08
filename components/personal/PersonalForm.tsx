"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DIVE_DEEPER_KEY, type DiveDeeperPrefill } from "@/components/results/DiveDeeper";
import { PERSONAL_PRICE_CHF } from "@/lib/personalOffer";


const inputClass = "w-full rounded-control border-[1.5px] border-line bg-paper px-3.5 py-3 focus:border-red focus:outline-none";

export function PersonalForm() {
  const [prefill, setPrefill] = useState<DiveDeeperPrefill | null>(null);
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DIVE_DEEPER_KEY);
      if (!raw) return;
      const value = JSON.parse(raw) as DiveDeeperPrefill;
      setPrefill(value);
      if (value.summary) setNotes(`Our current plan:\n${value.summary}\n\n`);
    } catch {
      // No prefill available.
    }
  }, []);

  const submit = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch("/api/paid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          searchId: prefill?.searchId ?? null,
          request: prefill?.request ?? null,
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          visitDate: String(data.get("visitDate") ?? "") || null,
          notes: notes.trim() || null,
        }),
      });
      const json = (await res.json()) as { success: boolean; error?: string };
      if (!json.success) throw new Error(json.error ?? "Something went wrong. Please try again.");
      setStatus("done");
      document.getElementById("request")?.scrollIntoView({ block: "start" });
    } catch (e: unknown) {
      setStatus("idle");
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  };

  if (status === "done") {
    return (
      <section id="request" aria-labelledby="request-title" className="scroll-mt-20 border-t border-line py-12 text-center">
        <h2 id="request-title" className="t-title">Got it.</h2>
        <p className="mx-auto mb-7 mt-2 max-w-[460px] text-muted">Thanks! Our team will look at your answers and get back to you with your personal plan.</p>
        <Link href="/" className="rounded-control border-[1.5px] border-red px-7 py-3.5 font-semibold text-red hover:bg-red-soft">
          Back to start
        </Link>
      </section>
    );
  }

  return (
    <section id="request" aria-labelledby="request-title" className="scroll-mt-20 border-t border-line pt-12">
      <h2 id="request-title" className="t-heading text-center">
        Tell us about your visitors
      </h2>
      <p className="mt-2 text-center text-muted">A real person from our team adapts your plan to your group, budget and timing.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
        className="mx-auto mt-6 max-w-[560px] space-y-4"
      >
        <div>
          <label htmlFor="name" className="mb-1.5 block text-sm font-medium">Your name</label>
          <input id="name" name="name" required maxLength={100} autoComplete="name" className={inputClass} />
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">Email</label>
          <input id="email" name="email" type="email" required maxLength={200} autoComplete="email" className={inputClass} />
        </div>
        <div>
          <label htmlFor="visitDate" className="mb-1.5 block text-sm font-medium">When are your visitors coming?</label>
          <input id="visitDate" name="visitDate" type="date" className={inputClass} />
        </div>
        <div>
          <label htmlFor="notes" className="mb-1.5 block text-sm font-medium">Anything we should know?</label>
          <textarea
            id="notes"
            value={notes}
            maxLength={2000}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. My parents don't like long walks, my dad loves trains, we want one really nice dinner."
            className={`${inputClass} min-h-[140px]`}
          />
        </div>
        {error && <p className="text-sm text-red" role="alert">{error}</p>}
        <button type="submit" disabled={status === "sending"} className="press inline-flex min-h-14 w-full items-center justify-center rounded-control bg-red px-9 text-lg font-semibold text-white shadow-[var(--shadow-card)] transition-colors hover:bg-red-dark disabled:opacity-50">
          {status === "sending" ? "Sending..." : `Get my personal plan for CHF ${PERSONAL_PRICE_CHF}`}
        </button>
        <p className="text-xs text-muted">
          Pricing and delivery are still being tested. No payment is taken. We save what you send here so our team can reply; see our{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-red">
            privacy page
          </Link>
          .
        </p>
      </form>
    </section>
  );
}
