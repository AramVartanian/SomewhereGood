import type { Metadata, Viewport } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { Inter, Playfair_Display } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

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
    <html lang="en" className={`${playfair.variable} ${inter.variable}`}>
      <body className="flex min-h-dvh flex-col bg-cream text-ink">
        <SiteHeader />
        {/* Grows to fill the screen, so the footer sits at the bottom on short pages and after the content on long ones. */}
        <div className="flex flex-1 flex-col *:w-full">{children}</div>
        <footer className="mt-auto px-5 pb-10 pt-5 text-center text-xs text-muted">
          Somewhere Good · Zurich · Place data from Google Maps, weather from Google. Opening times can change, check before you go.
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
