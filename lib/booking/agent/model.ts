import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModelTurn } from "@/lib/agent/loop";
import { serverEnv } from "@/lib/env";
import { BOOKING_SYSTEM_PROMPT } from "./prompt";
import { BOOKING_TOOL_DEFINITIONS } from "./tools";

/** A booking turn is one or two small tool calls; there is nothing long to write. */
const MAX_OUTPUT_TOKENS = 4_000;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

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
export function bookingTurn(): ModelTurn {
  const model = serverEnv().ANTHROPIC_MODEL;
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
