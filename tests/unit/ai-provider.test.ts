import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/lib/env";
import { activeModel, chatProvider } from "@/lib/ai/provider";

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
    expect(() => parseServerEnv({ ...GOOGLE, ANTHROPIC_API_KEY: "a", AI_PROVIDER: "mistral" })).toThrow(/AI_PROVIDER/);
  });

  it("uses OpenAI with its own key, model and default address when set to openai", () => {
    const env = parseServerEnv({ ...GOOGLE, AI_PROVIDER: "openai", OPENAI_API_KEY: "o", OPENAI_MODEL: "some-model" });

    expect(activeModel(env)).toBe("some-model");
    expect(env.OPENAI_BASE_URL).toBe("https://api.openai.com/v1/");
  });

  it("refuses OpenAI without its key or without a model, naming what is missing", () => {
    expect(() => parseServerEnv({ ...GOOGLE, AI_PROVIDER: "openai", OPENAI_MODEL: "m" })).toThrow(/OPENAI_API_KEY/);
    expect(() => parseServerEnv({ ...GOOGLE, AI_PROVIDER: "openai", OPENAI_API_KEY: "o" })).toThrow(/OPENAI_MODEL/);
  });

  it("accepts any OpenAI-compatible address in OPENAI_BASE_URL", () => {
    const env = parseServerEnv({ ...GOOGLE, AI_PROVIDER: "openai", OPENAI_API_KEY: "o", OPENAI_MODEL: "m", OPENAI_BASE_URL: "https://openrouter.ai/api/v1/" });

    expect(chatProvider(env)?.baseUrl).toBe("https://openrouter.ai/api/v1/");
  });
});

describe("chatProvider", () => {
  it("is null for Claude, which uses its own SDK", () => {
    expect(chatProvider(parseServerEnv({ ...GOOGLE, ANTHROPIC_API_KEY: "a" }))).toBeNull();
  });

  it("gives Nebius its key, address, model and max_tokens", () => {
    const env = parseServerEnv({ ...GOOGLE, AI_PROVIDER: "nebius", NEBIUS_API_KEY: "n" });

    expect(chatProvider(env)).toEqual({
      label: "Nebius",
      apiKey: "n",
      baseUrl: "https://api.tokenfactory.nebius.com/v1/",
      model: "moonshotai/Kimi-K2.5",
      tokenLimitField: "max_tokens",
    });
  });

  it("gives OpenAI max_completion_tokens, which its newer models require", () => {
    const env = parseServerEnv({ ...GOOGLE, AI_PROVIDER: "openai", OPENAI_API_KEY: "o", OPENAI_MODEL: "m" });

    expect(chatProvider(env)).toMatchObject({ label: "OpenAI", apiKey: "o", model: "m", tokenLimitField: "max_completion_tokens" });
  });

  it("accepts the provider name in any case", () => {
    expect(parseServerEnv({ ...GOOGLE, NEBIUS_API_KEY: "n", AI_PROVIDER: "Nebius" }).AI_PROVIDER).toBe("nebius");
  });
});
