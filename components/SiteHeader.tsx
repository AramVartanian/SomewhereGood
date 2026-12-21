"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { HOME_CONTAINER } from "@/lib/layout";
import { GITHUB_LABEL, GITHUB_LINK, HANDLES, IS_REPO_PUBLIC } from "@/lib/links";
import { useSweep } from "@/lib/plans/useSweep";
import { GithubMark } from "./GithubMark";
import { SiteMenu } from "./SiteMenu";

/** Shared page width, used by the header and the results canvas so everything lines up. */
export const PAGE_CONTAINER = "mx-auto w-full max-w-[1680px] px-4 sm:px-6";

/** The links in the middle of the header on larger screens. On a phone they live in the menu. */
const NAV_LINKS = [
  { href: "/about#how", label: "How it works", match: "/about" },
  { href: "/plans", label: "Your plans", match: "/plans" },
  { href: "/places", label: "Your places", match: "/places" },
  { href: "/results", label: "Agent evaluation", match: "/results" },
] as const;

const NAV_LINK = "inline-flex min-h-10 items-center whitespace-nowrap rounded-control px-3 text-sm font-medium transition-colors";

/**
 * One light bar on every page: the name on the left, the main links in the middle,
 * GitHub on the right. On a plan page it also offers a clear way back to a new plan.
 */
export function SiteHeader() {
  const pathname = usePathname();
  useSweep();
  const onHome = pathname === "/";
  const onPlan = pathname === "/plan" || pathname.startsWith("/plan/");

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-cream/90 backdrop-blur">
      <div className={`${onHome ? HOME_CONTAINER : PAGE_CONTAINER} grid h-16 grid-cols-[1fr_auto] items-center gap-4 lg:grid-cols-[1fr_auto_1fr]`}>
        <Link href="/" className="t-wordmark justify-self-start whitespace-nowrap" aria-label="Somewhere Good, home">
          Somewhere Good
        </Link>

        <nav aria-label="Main" className="max-lg:hidden">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const isCurrent = pathname === link.match;
              return (
                <li key={link.href}>
                  <Link href={link.href} aria-current={isCurrent ? "page" : undefined} className={`${NAV_LINK} ${isCurrent ? "text-red" : "text-ink hover:text-red"}`}>
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center justify-self-end gap-2">
          {onPlan && (
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-control border border-red px-3.5 text-sm font-semibold text-red transition hover:bg-red-soft"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" /> New plan
            </Link>
          )}
          {/* The mark, and on wide screens the handle too, so it is clear it leads to the maker's profile. */}
          <a
            href={GITHUB_LINK}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${GITHUB_LABEL} (opens in a new tab)`}
            title={GITHUB_LABEL}
            className="press inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-full px-2.5 text-sm font-medium text-ink transition-colors hover:bg-red-soft"
          >
            <GithubMark className="size-5" />
            <span className="max-lg:hidden">{IS_REPO_PUBLIC ? "Code" : HANDLES.github}</span>
          </a>
          <div className="lg:hidden">
            <SiteMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
