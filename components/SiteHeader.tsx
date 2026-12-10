"use client";

import Link from "next/link";
import { NEWSLETTER_URL } from "@/lib/siteMenu";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { SiteMenu } from "./SiteMenu";

/** Shared page width, used by the header and the results canvas so everything lines up. */
export const PAGE_CONTAINER = "mx-auto w-full max-w-[1680px] px-4 sm:px-6";

/**
 * Sticky header on one grid with the content below. On a plan page it offers a
 * clear way back to a new plan; everywhere it links to the done-for-you service.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const onStart = pathname.startsWith("/start");
  const onPlan = pathname.startsWith("/plan");
  const onPersonal = pathname.startsWith("/personal");
  // The landing hero already says the name, so the header goes quiet there; the focused flow gets a centred lockup.
  const chrome = onHome ? "" : onStart ? "bg-cream/90 backdrop-blur" : "border-b border-line/70 bg-cream/90 backdrop-blur";
  const layout = onStart ? "grid grid-cols-[1fr_auto_1fr]" : "flex justify-between";

  return (
    <header className={`${onHome ? "relative" : "sticky top-0"} z-40 ${chrome}`}>
      <div className={`${PAGE_CONTAINER} ${layout} h-16 items-center gap-4`}>
        {onStart && <span aria-hidden="true" />}
        {!onHome && (
          <Link href="/" className="font-serif text-[22px] font-semibold tracking-tight text-red" aria-label="Somewhere Good, home">
            Somewhere <i className="font-medium">Good</i>
          </Link>
        )}
        <nav className={`flex items-center gap-2 text-sm ${onStart ? "justify-end" : ""} ${onHome ? "ml-auto" : ""}`} aria-label="Main">
          {!onPersonal && (
            <a href={NEWSLETTER_URL} target="_blank" rel="noopener noreferrer" className="hidden rounded-control px-3 py-2 text-muted transition hover:text-red sm:inline-flex">
              Let us plan it for you
            </a>
          )}
          {onPlan && (
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-control border border-red px-3.5 py-2 font-semibold text-red transition hover:bg-red-soft">
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" /> New plan
            </Link>
          )}
          <SiteMenu />
        </nav>
      </div>
    </header>
  );
}
