import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
  // The PDF is written in JSX; Next compiles it in the app.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: ["lib/**/*.ts"],
      // Thin wrappers around external services and the e2e fixture replay.
      exclude: [
        "lib/db/**",
        "lib/redis.ts",
        "lib/ratelimit.ts",
        "lib/agent/model.ts",
        "lib/plan/fixture.ts",
        "lib/searches.ts",
        // The model API wrapper and the real browser, covered by tests/integration with BROWSER_TESTS=1.
        "lib/booking/agent/model.ts",
        "lib/booking/agent/playwrightSession.ts",
      ],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
