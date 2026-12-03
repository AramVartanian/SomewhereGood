import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { practiceSitesEnabled } from "@/lib/env";

export const metadata: Metadata = {
  title: "Practice booking page",
  description: "A practice page for testing booking flows. No real restaurant, no real bookings.",
  robots: { index: false, follow: false },
};

/** The flag is read per request, never baked in at build time. */
export const dynamic = "force-dynamic";

/*
 * The practice sites are stand-alone test pages. The root layout always adds the
 * app header, footer and page texture, so they are hidden here for these routes only.
 */
const STANDALONE_CSS = "body{background:#fff;color:#171717}body::before{display:none}body>header,body>footer{display:none}";

export default function PracticeLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  if (!practiceSitesEnabled()) notFound();
  return (
    <div className="min-h-dvh bg-white text-neutral-900" style={{ fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
      <style>{STANDALONE_CSS}</style>
      {children}
    </div>
  );
}
