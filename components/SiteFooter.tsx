import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { FooterLink } from "@/lib/footerLinks";
import { HANDLES, IS_REPO_PUBLIC, LINKS, MAKER } from "@/lib/links";
import { CityLights } from "./decor/CityLights";
import { NewYorkSkyline } from "./decor/NewYorkSkyline";
import { GithubMark } from "./GithubMark";
import { LinkedinMark } from "./LinkedinMark";

const LINK = "inline-flex min-h-9 items-center gap-2 text-white/75 transition-colors hover:text-white";
const HEADING = "text-xs font-semibold uppercase tracking-[0.12em] text-white/50";

function SiteMark({ className }: { className: string }) {
  return <ArrowUpRight className={className} strokeWidth={1.5} aria-hidden="true" />;
}

/** The maker's own profiles, each with the handle it leads to. */
const MAKER_LINKS = [
  { href: LINKS.personalSite, label: "Website", handle: HANDLES.site, Mark: SiteMark },
  { href: LINKS.linkedin, label: "LinkedIn", handle: HANDLES.linkedin, Mark: LinkedinMark },
  { href: LINKS.githubProfile, label: "GitHub", handle: HANDLES.github, Mark: GithubMark },
] as const;

interface SiteFooterProps {
  links: FooterLink[];
  /** Pages that show Google place data name it as the source. */
  showsPlaces: boolean;
}

/**
 * Night blue with grain and a field of city lights, New York drawn along the bottom.
 * The name and what it is, the site's pages, and who made it with his own profiles.
 */
export function SiteFooter({ links, showsPlaces }: SiteFooterProps) {
  return (
    <footer className="grain relative mt-auto overflow-hidden border-t border-white/10 bg-night text-sm">
      <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-70">
        <CityLights />
      </div>
      <div className="mx-auto grid w-full max-w-[1280px] gap-10 px-5 pb-6 pt-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1.2fr] lg:gap-16">
        <div className="sm:col-span-2 lg:col-span-1">
          <p className="t-wordmark text-[28px] text-white">Somewhere Good</p>
          <p className="mt-3 max-w-[36ch] text-base leading-relaxed text-white/75">An agent that plans a night out from real Google Maps places, and shows its work.</p>
          <Link
            href="/"
            className="press mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-night transition-colors hover:bg-white/90"
          >
            Plan your night out
          </Link>
        </div>
        <nav aria-label="About">
          <p className={HEADING}>The site</p>
          <ul className="mt-3">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={LINK}>
                  {link.label}
                </Link>
              </li>
            ))}
            {IS_REPO_PUBLIC && (
              <li>
                <a href={LINKS.repo} target="_blank" rel="noopener noreferrer" className={LINK}>
                  Source code
                </a>
              </li>
            )}
          </ul>
        </nav>
        <div>
          <p className={HEADING}>Made by {MAKER}</p>
          <ul className="mt-3 space-y-1">
            {MAKER_LINKS.map(({ href, label, handle, Mark }) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${MAKER} on ${label} (opens in a new tab)`} className={`${LINK} group`}>
                  <Mark className="size-4 flex-none" />
                  <span className="text-white">{label}</span>
                  <span className="truncate text-white/50 group-hover:text-white/75">{handle}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <NewYorkSkyline className="pointer-events-none h-28 w-full text-white sm:h-36" />
      <div className="border-t border-white/10 bg-night/60">
        <p className="mx-auto w-full max-w-[1280px] px-5 py-4 text-white/55 sm:px-6">
          {showsPlaces ? "Places, photos, opening hours, routes and weather from Google." : `Designed and built by ${MAKER}.`}
        </p>
      </div>
    </footer>
  );
}
