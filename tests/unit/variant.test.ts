import { describe, expect, it } from "vitest";
import { appVariant } from "@/lib/variant";

describe("appVariant", () => {
  it("uses the Vercel branch, an explicit override, or local", () => {
    expect(appVariant({ VERCEL_GIT_COMMIT_REF: "version-b" })).toBe("version-b");
    expect(appVariant({ VERCEL_GIT_COMMIT_REF: "version-b", APP_VARIANT: "b-test" })).toBe("b-test");
    expect(appVariant({})).toBe("local");
    expect(appVariant({ APP_VARIANT: "x".repeat(100) })).toHaveLength(60);
  });
});
