import type { Metadata, Viewport } from "next";
import { PageFrame } from "@/components/PageFrame";
import { SiteHeader } from "@/components/SiteHeader";
import { footerLinks } from "@/lib/footerLinks";
import { LINKS, MAKER } from "@/lib/links";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo";
import { Manrope, Playfair_Display } from "next/font/google";
import { PageAnalytics } from "@/components/PageAnalytics";
import "./globals.css";

/* One typeface for the whole site. The name in the header is a logo, set in an italic serif. */
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const wordmark = Playfair_Display({ subsets: ["latin"], weight: "600", style: "italic", variable: "--font-wordmark", display: "swap" });

/* No canonical here: each indexed page sets its own, so private pages never claim to be the start page. */
export const metadata: Metadata = {
  // Absolute base for canonical URLs and link previews: always the one public address.
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: MAKER, url: LINKS.personalSite }],
  creator: MAKER,
  // Proves to Google Search Console who runs the site. Public by design; removing it ends the access there.
  verification: { google: "Yn0_a49hWQQ0gEl3CA51RhZXSbTeAvxr43_-8x0_ve4" },
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    type: "website",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title: SITE_NAME, description: SITE_DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#0B1326",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${manrope.variable} ${wordmark.variable}`}>
      <body className="isolate flex min-h-dvh flex-col bg-night text-ink">
        <SiteHeader />
        <PageFrame links={footerLinks()}>{children}</PageFrame>
        <PageAnalytics />
      </body>
    </html>
  );
}
