import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModelTurn } from "@/lib/agent/loop";
import { nebiusTurn } from "@/lib/ai/nebius";
import { serverEnv } from "@/lib/env";
import { BOOKING_SYSTEM_PROMPT } from "./prompt";
import { BOOKING_TOOL_DEFINITIONS } from "./tools";

/** A booking turn is one or two small tool calls; there is nothing long to write. */
const MAX_OUTPUT_TOKENS = 4_000;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** The Haiku models have no server-side fallback after a refusal, so the parameter is left off for them. */
const NO_FALLBACK_PREFIX = "claude-haiku-";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (client) return client;
  client = new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY, maxRetries: 2 });
  return client;
}

/**
 * One streamed model call for the booking agent, in the same shape as the
 * planner's. The system block and the last tool carry cache breakpoints; the
 * top-level cache_control also caches the growing conversation, which is
 * resent with every page outline.
 */
function claudeBookingTurn(model: string): ModelTurn {
  const fallback = model.startsWith(NO_FALLBACK_PREFIX) ? {} : { betas: [FALLBACK_BETA], fallbacks: "default" as const };
  return async (messages, hooks, signal) => {
    const stream = getClient().beta.messages.stream(
      {
        model,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: BOOKING_SYSTEM_PROMPT,
        tools: BOOKING_TOOL_DEFINITIONS,
        tool_choice: { type: "auto" },
        thinking: { type: "adaptive" },
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
        ...fallback,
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
 * The booking agent's model call, from the provider AI_PROVIDER names (Claude by
 * default, or Nebius Token Factory). `modelOverride` lets an evaluation compare
 * models without touching the environment; everything else uses the configured model.
 */
export function bookingTurn(modelOverride?: string): ModelTurn {
  const env = serverEnv();
  if (env.AI_PROVIDER === "nebius") {
    return nebiusTurn({
      apiKey: env.NEBIUS_API_KEY ?? "",
      baseUrl: env.NEBIUS_BASE_URL,
      model: modelOverride ?? env.NEBIUS_MODEL,
      system: BOOKING_SYSTEM_PROMPT,
      tools: BOOKING_TOOL_DEFINITIONS,
      maxTokens: MAX_OUTPUT_TOKENS,
    });
  }
  return claudeBookingTurn(modelOverride ?? env.ANTHROPIC_MODEL);
}
