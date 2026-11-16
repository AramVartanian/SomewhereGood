import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["lib/**/*.ts"],
      // Thin wrappers around external services and the e2e fixture replay.
      exclude: ["lib/db/**", "lib/redis.ts", "lib/ratelimit.ts", "lib/agent/model.ts", "lib/plan/fixture.ts", "lib/searches.ts"],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
