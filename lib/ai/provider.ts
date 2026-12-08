/**
 * Which model API the planner and the booking agent use. One setting, AI_PROVIDER,
 * switches all model calls: "anthropic" (Claude, the default) or "nebius"
 * (Nebius Token Factory). Each provider has its own key and model setting.
 */
export const AI_PROVIDERS = ["anthropic", "nebius"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
/** A large model from the Nebius docs; check tool support for any other in the Nebius playground. */
export const DEFAULT_NEBIUS_MODEL = "moonshotai/Kimi-K2.5";
export const DEFAULT_NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1/";

/** The key each provider needs, named in the error when it is missing. */
export const PROVIDER_KEY: Record<AiProvider, "ANTHROPIC_API_KEY" | "NEBIUS_API_KEY"> = {
  anthropic: "ANTHROPIC_API_KEY",
  nebius: "NEBIUS_API_KEY",
};

interface ProviderEnv {
  AI_PROVIDER: AiProvider;
  ANTHROPIC_MODEL: string;
  NEBIUS_MODEL: string;
}

/** The model id in use for the chosen provider, for logs and eval reports. */
export function activeModel(env: ProviderEnv): string {
  return env.AI_PROVIDER === "nebius" ? env.NEBIUS_MODEL : env.ANTHROPIC_MODEL;
}
