"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { DIVE_DEEPER_KEY, type DiveDeeperPrefill } from "@/components/results/DiveDeeper";

const FEATURES = [
  "Hand-picked activities, restaurants and bars for your exact group",
  "Hour-by-hour schedule with travel times",
  "Reservation suggestions and a rainy-day backup",
  "One round of changes included",
];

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
      window.scrollTo(0, 0);
    } catch (e: unknown) {
      setStatus("idle");
      setError(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  };

  if (status === "done") {
    return (
      <main className="mx-auto max-w-[620px] px-5 py-16 text-center">
        <h1 className="t-title">Got it.</h1>
        <p className="mx-auto mb-7 mt-2 max-w-[460px] text-muted">Thanks! Our team will look at your answers and get back to you with your personal plan.</p>
        <Link href="/" className="rounded-control border-[1.5px] border-red px-7 py-3.5 font-semibold text-red hover:bg-red-soft">
          Back to start
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[620px] px-5 pb-16 pt-8">
      <span className="inline-block rounded-full border border-line bg-paper px-3 py-1 text-xs font-medium text-muted">Personal plan · concept</span>
      <h1 className="mt-3.5 t-title">A plan made by people who live here.</h1>
      <p className="mt-2.5 text-muted">You tell us about your visitors. A real person from our team adapts a plan to your group, budget and timing.</p>
      <ul className="my-5">
        {FEATURES.map((f) => (
          <li key={f} className="flex gap-2.5 border-b border-line py-2.5">
            <Check size={18} strokeWidth={1.5} className="mt-0.5 flex-none text-red" aria-hidden="true" /> {f}
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(e.currentTarget);
        }}
        className="space-y-4"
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
        <button type="submit" disabled={status === "sending"} className="rounded-control bg-red px-7 py-3.5 font-semibold text-white hover:bg-red-dark disabled:opacity-50">
          {status === "sending" ? "Sending..." : "Request my personal plan"}
        </button>
        <p className="text-xs text-muted">
          Pricing and delivery are still being tested. No payment is taken. We save what you send here so our team can reply; see our{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-red">
            privacy page
          </Link>
          .
        </p>
      </form>
    </main>
  );
}
