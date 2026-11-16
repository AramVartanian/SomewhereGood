"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";

/** Shared page width, used by the header and the results canvas so everything lines up. */
export const PAGE_CONTAINER = "mx-auto w-full max-w-[1680px] px-4 sm:px-6";

/**
 * Sticky header on one grid with the content below. On a plan page it offers a
 * clear way back to a new plan; everywhere it links to the done-for-you service.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const onPlan = pathname.startsWith("/plan");
  const onPersonal = pathname.startsWith("/personal");

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-cream/80 backdrop-blur-md">
      <div className={`${PAGE_CONTAINER} flex h-16 items-center justify-between gap-4`}>
        <Link href="/" className="font-serif text-[22px] font-bold tracking-tight text-red" aria-label="Somewhere Good, home">
          Somewhere <i className="font-medium">Good</i>
        </Link>
        <nav className="flex items-center gap-2 text-sm" aria-label="Main">
          {!onPersonal && (
            <Link href="/personal" className="hidden rounded-full px-3 py-2 text-muted transition hover:text-red sm:inline-flex">
              Let us plan it for you
            </Link>
          )}
          {onPlan && (
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-full border border-red px-3.5 py-2 font-semibold text-red transition hover:bg-red-soft">
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" /> New plan
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
