import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A lockfile in a parent folder otherwise confuses workspace root detection.
  outputFileTracingRoot: import.meta.dirname,
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
};

export default nextConfig;
