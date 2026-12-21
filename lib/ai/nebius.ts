import type { ModelTurn } from "@/lib/agent/loop";
import { fromChatCompletion, toChatMessages, toChatTools, type SystemPrompt, type ToolDefinition } from "./chatFormat";
import { ModelApiError } from "./errors";
import type { TokenLimitField } from "./provider";

export interface NebiusConfig {
  apiKey: string;
  /** OpenAI-compatible base address, ending in /v1/. */
  baseUrl: string;
  model: string;
  system: SystemPrompt;
  tools: readonly ToolDefinition[];
  maxTokens: number;
  /** Named in errors; defaults to Nebius. */
  label?: string;
  /** Defaults to max_tokens; OpenAI's newer models need max_completion_tokens. */
  tokenLimitField?: TokenLimitField;
}

function endpoint(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
}

/**
 * One model call to Nebius Token Factory, OpenAI or any OpenAI-compatible API, in the planner's ModelTurn shape.
 * Not streamed: the hooks are told about each tool call once the reply is in,
 * so the steps shown still match real tool calls, only a moment later than with Claude.
 */
export function nebiusTurn(config: NebiusConfig): ModelTurn {
  const tools = toChatTools(config.tools);
  const label = config.label ?? "Nebius";
  const tokenLimitField = config.tokenLimitField ?? "max_tokens";
  return async (messages, hooks, signal) => {
    const response = await fetch(endpoint(config.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        [tokenLimitField]: config.maxTokens,
        messages: toChatMessages(config.system, messages),
        ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
      }),
      signal,
    });
    if (!response.ok) throw new ModelApiError(`${label} API error ${response.status}`, response.status);
    const message = fromChatCompletion(await response.json().catch(() => null));
    for (const block of message.content) {
      if (block.type !== "tool_use") continue;
      hooks.onToolUseStart(block.name);
      hooks.onToolUseComplete(block);
    }
    return message;
  };
}
