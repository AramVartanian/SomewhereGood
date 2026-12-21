/**
 * Which model API the planner and the booking agent use. One setting, AI_PROVIDER,
 * switches all model calls: "anthropic" (Claude, the default), "nebius"
 * (Nebius Token Factory) or "openai" (OpenAI, or any OpenAI-compatible API
 * through OPENAI_BASE_URL). Each provider has its own key and model setting.
 */
export const AI_PROVIDERS = ["anthropic", "nebius", "openai"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
/** A large model from the Nebius docs; check tool support for any other in the Nebius playground. */
export const DEFAULT_NEBIUS_MODEL = "moonshotai/Kimi-K2.5";
export const DEFAULT_NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/";
export const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1/";

/** The key each provider needs, named in the error when it is missing. */
export const PROVIDER_KEY: Record<AiProvider, "ANTHROPIC_API_KEY" | "NEBIUS_API_KEY" | "OPENAI_API_KEY"> = {
  anthropic: "ANTHROPIC_API_KEY",
  nebius: "NEBIUS_API_KEY",
  openai: "OPENAI_API_KEY",
};

interface ProviderEnv {
  AI_PROVIDER: AiProvider;
  ANTHROPIC_MODEL: string;
  NEBIUS_API_KEY?: string;
  NEBIUS_MODEL: string;
  NEBIUS_BASE_URL: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  OPENAI_BASE_URL: string;
}

/** OpenAI's newer models refuse max_tokens and want max_completion_tokens; Nebius takes max_tokens. */
export type TokenLimitField = "max_tokens" | "max_completion_tokens";

/** Everything a call to an OpenAI-style chat completions API needs. */
export interface ChatProvider {
  label: string;
  apiKey: string;
  baseUrl: string;
  model: string;
  tokenLimitField: TokenLimitField;
}

/** The chat-completions settings for the chosen provider, or null for Claude, which uses its own SDK. */
export function chatProvider(env: ProviderEnv): ChatProvider | null {
  if (env.AI_PROVIDER === "nebius") {
    return { label: "Nebius", apiKey: env.NEBIUS_API_KEY ?? "", baseUrl: env.NEBIUS_BASE_URL, model: env.NEBIUS_MODEL, tokenLimitField: "max_tokens" };
  }
  if (env.AI_PROVIDER === "openai") {
    return { label: "OpenAI", apiKey: env.OPENAI_API_KEY ?? "", baseUrl: env.OPENAI_BASE_URL, model: env.OPENAI_MODEL ?? "", tokenLimitField: "max_completion_tokens" };
  }
  return null;
}

/** The model id in use for the chosen provider, for logs and eval reports. */
export function activeModel(env: ProviderEnv): string {
  return chatProvider(env)?.model ?? env.ANTHROPIC_MODEL;
}
