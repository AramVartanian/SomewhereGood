import type { Metadata, Viewport } from "next";
import { PageFrame } from "@/components/PageFrame";
import { SiteHeader } from "@/components/SiteHeader";
import { footerLinks } from "@/lib/footerLinks";
import { Manrope, Playfair_Display } from "next/font/google";
import { PageAnalytics } from "@/components/PageAnalytics";
import "./globals.css";

/* One typeface for the whole site. The name in the header is a logo, set in an italic serif. */
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const wordmark = Playfair_Display({ subsets: ["latin"], weight: "600", style: "italic", variable: "--font-wordmark", display: "swap" });

export const metadata: Metadata = {
  // Absolute base for link previews (OG image). Vercel sets the production domain for us.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:4747"),
  ),
  title: "Somewhere Good",
  description: "Plan a night out, a day or a whole weekend in New York or any city. An agent picks real Google Maps places and shows each step.",
  openGraph: {
    title: "Somewhere Good",
    description: "Plan your night out, a day or a whole weekend, from real Google Maps places.",
    type: "website",
  },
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
