"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { FooterLink } from "@/lib/footerLinks";
import { CityLights } from "./decor/CityLights";
import { SiteFooter } from "./SiteFooter";
import manhattan from "@/public/images/manhattan-dusk.jpg";

/** Pages that show place data name Google as the source; the others do not need the line. */
const SHOWS_PLACES = ["/plan", "/places", "/p"];

/** The plan needs the full width for its list and map; every other page is a reading column, so the city shows around it. */
const WIDE_PAGES = ["/plan", "/p", "/admin"];

/** Pages that build their own layout on the photo: a white title over the city, then their own panels. */
const PHOTO_PAGES = ["/start", "/plans", "/places", "/results"];

/** Whether the path is one of these pages or below it: "/plan" matches "/plan/1" but not "/plans". */
const isUnder = (pathname: string, pages: readonly string[]) => pages.some((page) => pathname === page || pathname.startsWith(`${page}/`));

/**
 * The city photo sits still behind every page. The start page lies directly on it;
 * every other page sits on one light sheet over it, so text and maps stay easy to read.
 */
export function PageFrame({ children, links }: { children: ReactNode; links: FooterLink[] }) {
  const pathname = usePathname();
  const onHome = pathname === "/";
  // The questions, the lists and the evaluation bring their own panels, so they lie on the photo like the start page.
  const onPhoto = onHome || isUnder(pathname, PHOTO_PAGES);
  const showsPlaces = isUnder(pathname, SHOWS_PLACES);
  const isWide = isUnder(pathname, WIDE_PAGES);
  // The practice booking sites stand in for other companies' pages: none of this site's frame shows there.
  if (isUnder(pathname, ["/practice"])) return <div className="flex flex-1 flex-col *:w-full">{children}</div>;

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 -z-10 bg-night">
        <Image src={manhattan} alt="" fill priority placeholder="blur" sizes="100vw" className="object-cover object-[50%_55%]" />
        {/* Night blue from top and bottom keeps white text readable on any part of the skyline; inner pages dim it further. */}
        <div
          className={
            onHome
              ? "absolute inset-0 bg-[linear-gradient(180deg,rgba(11,19,38,0.65)_0%,rgba(11,19,38,0.3)_40%,rgba(11,19,38,0.55)_65%,rgba(11,19,38,0.9)_100%)]"
              : "absolute inset-0 bg-[linear-gradient(180deg,rgba(11,19,38,0.62)_0%,rgba(11,19,38,0.3)_50%,rgba(11,19,38,0.7)_100%)]"
          }
        />
        {/* The moving lights belong to the start page; every other page keeps the photo calm. */}
        {onHome && <CityLights />}
      </div>

      {onPhoto ? (
        <div className="flex flex-1 flex-col *:w-full">{children}</div>
      ) : (
        <div className={`mx-auto flex w-full flex-1 flex-col sm:px-4 ${isWide ? "max-w-[1712px]" : "max-w-[1040px] pt-6 sm:pt-12"}`}>
          {/* The plan fills the screen; a reading page ends where its text ends, with the city below it. */}
          {/* The plan starts right under the header, with no strip of photo for it to scroll past. */}
          <div
            className={`flex flex-col bg-cream shadow-[var(--shadow-pop)] *:w-full ${isWide ? "flex-1 sm:rounded-b-card" : "mb-6 min-h-[50svh] rounded-t-card sm:mb-12 sm:rounded-card"}`}
          >
            {children}
          </div>
        </div>
      )}

      <SiteFooter links={links} showsPlaces={showsPlaces} />
    </>
  );
}
