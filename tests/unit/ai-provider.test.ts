import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/env";
import { activeModel } from "@/lib/ai/provider";

const GOOGLE = { GOOGLE_MAPS_SERVER_KEY: "g" };

describe("AI_PROVIDER", () => {
  it("defaults to Claude", () => {
    // Arrange, Act
    const env = parseServerEnv({ ...GOOGLE, ANTHROPIC_API_KEY: "a" });

    // Assert
    expect(env.AI_PROVIDER).toBe("anthropic");
    expect(activeModel(env)).toBe("claude-sonnet-5-5");
  });

  it("uses the Nebius model when set to nebius", () => {
    const env = parseServerEnv({ ...GOOGLE, AI_PROVIDER: "nebius", NEBIUS_API_KEY: "n", NEBIUS_MODEL: "vendor/model" });

    expect(activeModel(env)).toBe("vendor/model");
    expect(env.NEBIUS_BASE_URL).toBe("https://api.tokenfactory.nebius.com/v1/");
  });

  it("needs no Anthropic key when Nebius is chosen", () => {
    expect(() => parseServerEnv({ ...GOOGLE, AI_PROVIDER: "nebius", NEBIUS_API_KEY: "n" })).not.toThrow();
  });

  it("refuses Nebius without its key, naming the missing variable", () => {
    expect(() => parseServerEnv({ ...GOOGLE, AI_PROVIDER: "nebius", ANTHROPIC_API_KEY: "a" })).toThrow(/NEBIUS_API_KEY/);
  });

  it("refuses Claude without its key, naming the missing variable", () => {
    expect(() => parseServerEnv({ ...GOOGLE })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("refuses an unknown provider", () => {
    expect(() => parseServerEnv({ ...GOOGLE, ANTHROPIC_API_KEY: "a", AI_PROVIDER: "openai" })).toThrow(/AI_PROVIDER/);
  });

  it("accepts the provider name in any case", () => {
    expect(parseServerEnv({ ...GOOGLE, NEBIUS_API_KEY: "n", AI_PROVIDER: "Nebius" }).AI_PROVIDER).toBe("nebius");
  });
});
