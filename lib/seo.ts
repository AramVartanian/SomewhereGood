import type { Metadata } from "next";
import { LINKS, MAKER } from "@/lib/links";

/**
 * The one address search engines should index. The site also answers on other Vercel addresses;
 * every page names this one as canonical so they are not counted as duplicates.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://somewheregood.vercel.app").replace(/\/+$/, "");

export const SITE_NAME = "Somewhere Good";

export const SITE_DESCRIPTION =
  "Plan a night out, a day or a weekend with an AI planner that only picks real Google Maps places and shows every step. New York, London, Paris, Zurich.";

/** The site's link preview picture (app/opengraph-image.tsx). A page that sets its own preview text must name it again. */
export const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Somewhere Good: plan your night out, a day or a whole weekend",
} as const;

/** Public pages worth finding in search, in the order the sitemap lists them. */
export const INDEXED_PAGES = [
  { path: "/", priority: 1 },
  { path: "/about", priority: 0.8 },
  { path: "/results", priority: 0.7 },
  { path: "/privacy", priority: 0.3 },
] as const;

/** Paths crawlers should not visit: private tools, the practice booking sites and the API. */
export const DISALLOWED_PATHS = ["/api/", "/admin", "/practice"] as const;

interface PageSeo {
  /** Short page title; the layout adds " | Somewhere Good". */
  title: string;
  description: string;
  /** The page's path, for its canonical URL and link previews. */
  path: string;
}

/** Title, description, canonical URL and link-preview text for one indexed page. */
export function pageMetadata({ title, description, path }: PageSeo): Metadata {
  const shareTitle = `${title} | ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title: shareTitle, description, url: path, siteName: SITE_NAME, type: "website", locale: "en_US", images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title: shareTitle, description, images: [SHARE_IMAGE] },
  };
}

/** Structured data for the start page: what the site is and who made it. */
export function siteJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    applicationCategory: "TravelApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    creator: {
      "@type": "Person",
      name: MAKER,
      url: LINKS.personalSite,
      sameAs: [LINKS.githubProfile, LINKS.linkedin],
    },
  };
}

/** Structured data for About: the person who made the site. */
export function personJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: MAKER,
    url: LINKS.personalSite,
    sameAs: [LINKS.githubProfile, LINKS.linkedin],
    knowsAbout: ["AI agents", "Agent evaluation", "Product design"],
  };
}

/** JSON for a script tag, with "<" escaped so text in it can never close the tag. */
export function jsonLdScript(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
