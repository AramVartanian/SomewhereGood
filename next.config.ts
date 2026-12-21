import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/*
 * Content Security Policy. Hosts are the ones Google Maps JS documents for an
 * allowlist policy, plus Vercel Analytics. Known debt: 'unsafe-inline' (Next.js
 * inline bootstrap scripts) and 'unsafe-eval' (Google Maps JS) stay until the
 * app moves to nonce-based scripts; the rest of the policy still blocks plugins,
 * framing, foreign form targets, base-tag hijacks and unknown hosts.
 */
const cspWith = (frameAncestors: string): string =>
  [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    `frame-ancestors ${frameAncestors}`,
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://va.vercel-scripts.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com https://*.ggpht.com",
    "font-src 'self' https://fonts.gstatic.com",
    `connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://va.vercel-scripts.com data: blob:${isDev ? " ws: wss:" : ""}`,
    "frame-src 'self' https://*.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

const csp = cspWith("'none'");

/*
 * Practice booking pages (test tools, 404 unless PRACTICE_SITES=1). They are never
 * indexed, and the embedded practice flow may be framed by this site only.
 */
const practiceHeaders = [{ key: "X-Robots-Tag", value: "noindex" }];
const practiceFrameHeaders = [
  { key: "Content-Security-Policy", value: cspWith("'self'") },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
];

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // A lockfile in a parent folder otherwise confuses workspace root detection.
  outputFileTracingRoot: import.meta.dirname,
  poweredByHeader: false,
  // The PDF route and the link preview read their font (and the preview its photo) from disk.
  outputFileTracingIncludes: {
    "/api/plans/[id]/pdf": ["./assets/fonts/*.woff"],
    "/opengraph-image": ["./assets/fonts/manrope-latin-700-normal.woff", "./public/images/manhattan-dusk.jpg"],
  },
  // Place photos come through our own redirect route with a query string.
  images: { localPatterns: [{ pathname: "/api/photo" }] },
  // The personal plan offer is gone; old links land on the start page.
  async redirects() {
    return [{ source: "/personal", destination: "/", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/practice/:path*", headers: practiceHeaders },
      { source: "/practice/widget/frame", headers: practiceFrameHeaders },
    ];
  },
};

export default nextConfig;
