import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { footerLinks } from "@/lib/footerLinks";
import { Figtree, Instrument_Sans, Inter, Playfair_Display, Source_Sans_3 } from "next/font/google";
import { DEFAULT_FONT, fontChoiceScript, isFontSwitchEnabled } from "@/lib/fonts";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

/* The default secondary font. */
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

/*
 * Temporary candidates while the owner picks a font on the real page (see lib/fonts.ts).
 * Not preloaded, and on production their classes are not applied, so the browser never fetches them.
 */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const instrument = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap", preload: false });
const source = Source_Sans_3({ subsets: ["latin"], variable: "--font-source", display: "swap", preload: false });

const fontSwitch = isFontSwitchEnabled(process.env.VERCEL_ENV);
const fontClasses = [playfair.variable, figtree.variable, ...(fontSwitch ? [inter.variable, instrument.variable, source.variable] : [])].join(" ");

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
    // The font switch script may change data-font before hydration.
    <html lang="en" className={fontClasses} data-font={DEFAULT_FONT} suppressHydrationWarning>
      {fontSwitch && (
        <head>
          <script dangerouslySetInnerHTML={{ __html: fontChoiceScript() }} />
        </head>
      )}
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
