import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A lockfile in a parent folder otherwise confuses workspace root detection.
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // Place photos come through our own redirect route with a query string.
  images: { localPatterns: [{ pathname: "/api/photo" }] },
};

export default nextConfig;
