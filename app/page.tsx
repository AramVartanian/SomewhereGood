import type { Metadata } from "next";
import { StartHero } from "@/components/landing/StartHero";
import { HOME_CONTAINER } from "@/lib/layout";
import { jsonLdScript, SITE_DESCRIPTION, SITE_NAME, siteJsonLd } from "@/lib/seo";

const HOME_TITLE = `${SITE_NAME}: plan your night out from real Google Maps places`;

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: HOME_TITLE, description: SITE_DESCRIPTION, url: "/", siteName: SITE_NAME, type: "website", locale: "en_US" },
  twitter: { card: "summary_large_image", title: HOME_TITLE, description: SITE_DESCRIPTION },
};

/** The start page lies directly on the city photo: a headline, one bar, and the questions as the second way in. */
export default function Home() {
  return (
    <main className={`${HOME_CONTAINER} flex min-h-[calc(100svh-7.5rem)] flex-col pb-[8svh] pt-[12svh] sm:pt-[14svh] text-center text-white`}>
      {/* Structured data for search engines: what the site is and who made it. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(siteJsonLd()) }} />
      <StartHero />
    </main>
  );
}
