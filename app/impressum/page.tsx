import type { Metadata } from "next";
import { isImpressumComplete, LEGAL, missingLegalFields } from "@/lib/legal";

const complete = isImpressumComplete();

export const metadata: Metadata = {
  title: "Impressum | Somewhere Good",
  description: "Who runs Somewhere Good and how to reach them.",
  // Not indexed until the owner's details are filled in.
  robots: complete ? { index: true, follow: true } : { index: false, follow: false },
};

const FIELD_NAMES = { name: "name", address: "postal address", email: "email address" } as const;

export default function ImpressumPage() {
  const missing = missingLegalFields();
  return (
    <main className="mx-auto max-w-[680px] px-5 pb-20 pt-10 sm:pt-14">
      <h1 className="t-title">Impressum</h1>
      {complete ? (
        <div className="mt-6 space-y-5 text-base text-ink">
          <p>
            <span className="block text-sm text-muted">Responsible</span>
            {LEGAL.name}
          </p>
          <p>
            <span className="block text-sm text-muted">Address</span>
            {LEGAL.addressLines
              .filter((line) => line.trim())
              .map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
          </p>
          <p>
            <span className="block text-sm text-muted">Contact</span>
            <a href={`mailto:${LEGAL.email}`} className="text-red underline underline-offset-2">
              {LEGAL.email}
            </a>
            {LEGAL.phone.trim() && <span className="block">{LEGAL.phone}</span>}
          </p>
        </div>
      ) : (
        <div className="mt-6 rounded-card border border-line bg-paper p-5" role="status">
          <p className="text-base font-semibold text-ink">Not yet published</p>
          <p className="mt-2 text-sm text-muted">The details of who runs Somewhere Good are still to be added. Missing: {missing.map((f) => FIELD_NAMES[f]).join(", ")}.</p>
        </div>
      )}
    </main>
  );
}
