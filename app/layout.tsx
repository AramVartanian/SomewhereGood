import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { footerLinks } from "@/lib/footerLinks";
import { Figtree, Playfair_Display } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

/* The secondary font for body text, labels and controls. */
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export const metadata: Metadata = {
  // Absolute base for link previews (OG image). Vercel sets the production domain for us.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:4747"),
  ),
  title: "Somewhere Good",
  description: "Your people & the perfect plan. Real places for when friends and family visit.",
  openGraph: {
    title: "Somewhere Good",
    description: "Your people & the perfect plan.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#FBF8F1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${playfair.variable} ${figtree.variable}`}>
      <body className="flex min-h-dvh flex-col bg-cream text-ink">
        <SiteHeader />
        {/* Grows to fill the screen, so the footer sits at the bottom on short pages and after the content on long ones. */}
        <div className="flex flex-1 flex-col *:w-full">{children}</div>
        <footer className="mt-auto px-5 pb-10 pt-5 text-center text-xs text-muted">
          <p>Somewhere Good · Zurich · Place data from Google Maps, weather from Google. Opening times can change, check before you go.</p>
          <nav aria-label="About" className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
            {footerLinks().map((link) => (
              <Link key={link.href} href={link.href} className="underline-offset-2 hover:text-red hover:underline">
                {link.label}
              </Link>
            ))}
          </nav>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
