import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { nebiusTurn } from "@/lib/ai/nebius";
import { serverEnv } from "@/lib/env";
import type { ModelTurn } from "./loop";
import { SYSTEM_PROMPT } from "./prompt";
import { TOOL_DEFINITIONS } from "./tools";

const MAX_OUTPUT_TOKENS = 16_000;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (client) return client;
  client = new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY, maxRetries: 2 });
  return client;
}

/**
 * One streamed Claude call. Low effort keeps a full plan within the 25 second
 * budget; server-side fallbacks reroute a safety decline instead of failing.
 */
function claudeTurn(model: string): ModelTurn {
  return async (messages, hooks, signal) => {
    const stream = getClient().beta.messages.stream(
      {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: SYSTEM_PROMPT,
        tools: TOOL_DEFINITIONS,
        tool_choice: { type: "auto" },
        thinking: { type: "adaptive" },
        output_config: { effort: "low" },
        betas: [FALLBACK_BETA],
        fallbacks: "default",
        messages,
      },
      { signal },
    );
    stream.on("streamEvent", (event) => {
      if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
        hooks.onToolUseStart(event.content_block.name);
      }
    });
    stream.on("contentBlock", (block) => {
      if (block.type === "tool_use") hooks.onToolUseComplete(block);
    });
    return stream.finalMessage();
  };
}

/**
 * The planner's model call, from the provider AI_PROVIDER names (Claude by default,
 * or Nebius Token Factory). The model comes from that provider's setting unless one
 * is passed in (the eval's --model flag does that to compare models without
 * touching the environment).
 */
export function plannerTurn(modelOverride?: string): ModelTurn {
  const env = serverEnv();
  if (env.AI_PROVIDER === "nebius") {
    return nebiusTurn({
      apiKey: env.NEBIUS_API_KEY ?? "",
      baseUrl: env.NEBIUS_BASE_URL,
      model: modelOverride ?? env.NEBIUS_MODEL,
      system: SYSTEM_PROMPT,
      tools: TOOL_DEFINITIONS,
      maxTokens: MAX_OUTPUT_TOKENS,
    });
  }
  return claudeTurn(modelOverride ?? env.ANTHROPIC_MODEL);
}
